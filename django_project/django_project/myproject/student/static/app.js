// Real data will come from backend APIs (MySQL). remove dummy state.
const DB = {
  admins: [],
  tenants: [],
  rooms: [],
  complaints: [],
  notices: [],
  members: []
};


let state = {
  currentPage: 'page-landing',
  loginRole: 'admin',
  signupRole: 'admin',
  selectedFloor: null,
  currentAdminPanel: 'overview',
  currentTenantPanel: 'home',
  currentTenant: null,
};


function navigateTo(pageId, sub) {
  try {
    const current = document.querySelector('.page.active');
    if (current) {
      current.style.opacity = '0';
      current.style.transform = 'translateY(-10px)';
      setTimeout(() => {
        current.classList.remove('active');
        current.style.opacity = '';
        current.style.transform = '';
        activatePage(pageId, sub);
      }, 220);
    } else {
      activatePage(pageId, sub);
    }
  } catch (error) {
    console.error('Error in navigateTo:', error);
  }
}

function verifyUserAccess(requiredRole) {
  "use strict";
  if (!state.loggedInUser) return false;
  const userRole = (state.loggedInUser.role || '').toLowerCase().trim();
  return userRole === (requiredRole || '').toLowerCase().trim();
}

function activatePage(pageId, sub) {
  try {
    const target = document.getElementById(pageId);
    if (!target) return;
    
    // Role-based access control - Strict enforcement
    const userRole = state.loggedInUser ? (state.loggedInUser.role || '').toLowerCase().trim() : null;
    
    // Admin page protection: Only admins can access
    if (pageId === 'page-admin') {
      if (!state.loggedInUser || userRole !== 'admin') {
        if (state.loggedInUser) {
          showToast('❌ Only admins can access the admin dashboard. Redirecting to tenant portal.', 'error');
          return navigateTo('page-tenant');
        } else {
          // Not logged in - redirect to login
          showToast('Please log in first', 'warning');
          return navigateTo('page-auth', 'login');
        }
      }
    }
    
    // Tenant page protection: Only tenants can access
    if (pageId === 'page-tenant') {
      if (!state.loggedInUser || userRole !== 'tenant') {
        if (state.loggedInUser) {
          showToast('❌ Only tenants can access the tenant portal. Redirecting to admin dashboard.', 'error');
          return navigateTo('page-admin');
        } else {
          // Not logged in - redirect to login
          showToast('Please log in first', 'warning');
          return navigateTo('page-auth', 'login');
        }
      }
    }
    
    target.classList.add('active');
    state.currentPage = pageId;

    if (pageId === 'page-auth') {
      if (sub === 'signup') switchForm('signup');
      else if (sub === 'login-tenant') { switchForm('login'); setRole('tenant'); }
      else { switchForm('login'); setRole('admin'); }
    }
    if (pageId === 'page-admin') renderAdminData();
    if (pageId === 'page-tenant') renderTenantData();
    updateUserInfoUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    console.error('Error in activatePage:', error);
  }
}


function smoothScrollTo(el) {
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


function setRole(r) {
  state.loginRole = r;
  document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
  const btn = document.getElementById('rbtn-' + r);
  if (btn) btn.classList.add('active');
}

function setSignupRole(r) {
  state.signupRole = r;
  document.querySelectorAll('#form-signup .role-btn').forEach(b => b.classList.remove('active'));
  const btn = document.getElementById('srbtn-' + r);
  if (btn) btn.classList.add('active');
  const tf = document.getElementById('su-tenant-fields');
  if (tf) tf.style.display = r === 'admin' ? 'none' : 'grid';
}

function switchForm(which) {
  const login  = document.getElementById('form-login');
  const signup = document.getElementById('form-signup');
  if (which === 'signup') {
    login.classList.add('hidden'); signup.classList.remove('hidden');
  } else {
    signup.classList.add('hidden'); login.classList.remove('hidden');
  }
}

function fillCreds(u, p) {
  document.getElementById('login-user').value = u;
  document.getElementById('login-pass').value = p;
}

function togglePass(id, btn) {
  const inp = document.getElementById(id) || btn.previousElementSibling;
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
  btn.textContent = inp.type === 'password' ? '👁' : '🙈';
}

function doLogin(event) {
  if (event) event.preventDefault();
  
  const u = document.getElementById('login-user').value.trim();
  const p = document.getElementById('login-pass').value.trim();

  if (!u || !p) {
    document.getElementById('login-error').style.display = 'block';
    return;
  }

  fetch('/api/login/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: u,
      password: p
    })
  })
  .then(res => res.json())
  .then(data => {
    if (data.status === "success") {
      // Validate and sanitize role from API response
      const role = (data.role || '').toLowerCase().trim();
      
      if (role !== 'admin' && role !== 'tenant') {
        console.error('Invalid role from server:', data.role);
        document.getElementById('login-error').textContent = '❌ Invalid user role configuration. Please contact support.';
        document.getElementById('login-error').style.display = 'block';
        return;
      }
      
      // Store user data in state with validated role
      state.loggedInUser = {
        id: data.user_id,
        username: data.username,
        email: data.email,
        role: role,  // Use validated, lowercase role
        full_name: data.full_name,
        floor_no: data.floor_no,
        room_no: data.room_no
      };
      
      // Update UI role selector to match actual user role
      state.loginRole = role;
      
      // Hide login error
      document.getElementById('login-error').style.display = 'none';
      
      // Redirect based on user's actual role from database
      console.log('User logged in with role:', role);
      
      if (role === "admin") {
        showToast('✅ Welcome Admin! Loading your dashboard...', 'success');
        navigateTo('page-admin');
        loadTenantData();
      } else if (role === "tenant") {
        showToast('✅ Welcome Tenant! Loading your portal...', 'success');
        navigateTo('page-tenant');
      }
      
      updateUserInfoUI();
      initComplaintSidebarBadge();
    } else {
      document.getElementById('login-error').style.display = 'block';
      shakeElement(document.getElementById('login-btn'));
    }
  })
  .catch(error => {
    console.error('Login error:', error);
    document.getElementById('login-error').style.display = 'block';
  });
}

function doSignup() {
  const fullName = document.getElementById('signup-name').value;
  const phone = document.getElementById('signup-phone').value;
  const email = document.getElementById('signup-email').value;
  const username = document.getElementById('signup-user').value;
  const password = document.getElementById('signup-pass').value;
  const role = state.signupRole || 'admin';
  
  let floorNo = null;
  let roomNo = '';
  
  if (role === 'tenant') {
    floorNo = document.getElementById('signup-floor').value;
    roomNo = document.getElementById('signup-room').value;
  }

  if (!fullName || !email || !username || !password) {
    document.getElementById('signup-error').style.display = 'block';
    return;
  }

  const signupData = {
    full_name: fullName,
    phone: phone,
    email: email,
    username: username,
    password: password,
    role: role
  };

  if (role === 'tenant') {
    signupData.floor_no = floorNo;
    signupData.room_no = roomNo;
  }

  fetch('/api/signup/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(signupData)
  })
  .then(res => res.json())
  .then(data => {
    if (data.status === "success") {
      showToast('Account created! Please log in.', 'success');
      switchForm('login');
      // Clear signup form
      document.getElementById('signup-name').value = '';
      document.getElementById('signup-phone').value = '';
      document.getElementById('signup-email').value = '';
      document.getElementById('signup-user').value = '';
      document.getElementById('signup-pass').value = '';
      document.getElementById('signup-floor').value = '';
      document.getElementById('signup-room').value = '';
    } else {
      document.getElementById('signup-error').textContent = '❌ ' + (data.message || 'Signup failed');
      document.getElementById('signup-error').style.display = 'block';
      shakeElement(document.getElementById('signup-btn'));
    }
  })
  .catch(error => {
    console.error('Signup error:', error);
    document.getElementById('signup-error').style.display = 'block';
  });
}

function doLogout() {
  // Clear user data completely
  state.loggedInUser = null;
  state.loginRole = 'admin';
  state.currentAdminPanel = 'overview';
  state.currentTenantPanel = 'home';
  
  // Clear form errors
  const loginError = document.getElementById('login-error');
  if (loginError) loginError.style.display = 'none';
  
  // Clear input fields
  document.getElementById('login-user').value = '';
  document.getElementById('login-pass').value = '';
  
  navigateTo('page-landing');
  showToast('Logged out successfully. See you soon! 👋');
}

function updateUserInfoUI() {
  const user = state.loggedInUser;
  if (!user) return;

  // Admin header
  const adminName = document.querySelector('#page-admin .sb-footer .un');
  const adminEmail = document.querySelector('#page-admin .sb-footer .ue');
  const adminTitle = document.querySelector('#page-admin .ah-title span');
  if (adminName) adminName.textContent = user.full_name || user.username;
  if (adminEmail) adminEmail.textContent = user.email || user.username;
  if (adminTitle) adminTitle.textContent = user.username;

  // Tenant header
  const tenantName = document.querySelector('#page-tenant .sb-footer .un');
  const tenantRoom = document.querySelector('#page-tenant .sb-footer .ue');
  const tenantTitle = document.querySelector('#page-tenant .th-content h1 span');
  const tenantDetailLine = document.querySelector('#page-tenant .th-content p');
  if (tenantName) tenantName.textContent = user.full_name || user.username;
  if (tenantTitle) tenantTitle.textContent = user.full_name || user.username;
  if (tenantRoom && user.room_no && user.floor_no) tenantRoom.textContent = `Room ${user.room_no} · Floor ${user.floor_no}`;
  if (tenantDetailLine && user.room_no && user.floor_no) tenantDetailLine.textContent = `Room ${user.room_no} · Floor ${user.floor_no}`;
}

function loadTenantData() {
  return fetch('/api/tenants/')
    .then(res => res.json())
    .then(data => {
      if (data.status === 'success' && Array.isArray(data.tenants)) {
        DB.tenants = data.tenants;
        renderTenantTable();
      }
    })
    .catch(err => {
      console.error('Could not load tenant data:', err);
      // Don't throw error, just log it
    });
}

function triggerTenantImport() {
  const input = document.getElementById('tenant-import-file');
  if (input) input.click();
}

function handleTenantImportFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  fetch('/api/tenants/import/', {
    method: 'POST',
    body: formData
  })
  .then(res => res.json())
  .then(result => {
    if (result.status === 'success') {
      showToast(result.message || 'Tenant import complete!', 'success');
      loadTenantData();
    } else {
      showToast(result.message || 'Tenant import failed', 'error');
      console.error(result.errors || 'Import error', result);
    }
  })
  .catch(err => {
    showToast('Could not import tenants: ' + err.message, 'error');
    console.error('Excel import failed', err);
  })
  .finally(() => {
    if (e.target) e.target.value = '';
  });
}

function shakeElement(el) {
  if (!el) return;
  el.style.animation = 'none';
  el.style.transition = 'transform 0.1s';
  let count = 0;
  const shake = setInterval(() => {
    el.style.transform = count % 2 === 0 ? 'translateX(6px)' : 'translateX(-6px)';
    count++;
    if (count > 6) { clearInterval(shake); el.style.transform = ''; }
  }, 60);
}


function adminNav(panel, clickedEl) {
  state.currentAdminPanel = panel;


  const pw = document.querySelector('.panels-wrap');
  if (pw) pw.scrollIntoView({ behavior: 'smooth', block: 'start' });

 
  document.querySelectorAll('#page-admin .nav-item').forEach(n => n.classList.remove('active'));
  if (clickedEl) clickedEl.classList.add('active');
  else {
    document.querySelectorAll('#page-admin .nav-item').forEach(n => {
      if (n.textContent.toLowerCase().includes(panel)) n.classList.add('active');
    });
  }

 
  document.querySelectorAll('#page-admin .panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('panel-' + panel);
  if (target) target.classList.add('active');
}


function tenantNav(panel, clickedEl) {
  const pw = document.querySelector('#page-tenant .panels-wrap');
  if (pw) pw.scrollIntoView({ behavior: 'smooth', block: 'start' });

  document.querySelectorAll('#page-tenant .nav-item').forEach(n => n.classList.remove('active'));
  if (clickedEl) clickedEl.classList.add('active');

  document.querySelectorAll('#page-tenant .panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('tpanel-' + panel);
  if (target) target.classList.add('active');
}


async function renderAdminData() {
  try {
    await loadTenantData();
    await loadComplaints();
    await loadMembers();
    renderOverviewComplaints();
    renderFloorList();
    renderComplaintFeed();
    renderTenantTable();
    renderComplaintTable();
    renderNotices('admin-notice-list');
    animateCounters();
  } catch (error) {
    console.error('Error in renderAdminData:', error);
    // Continue with rendering even if data loading fails
    renderOverviewComplaints();
    renderFloorList();
    renderComplaintFeed();
    renderTenantTable();
    renderComplaintTable();
    renderNotices('admin-notice-list');
    animateCounters();
  }
}

async function renderTenantData() {
  try {
    if (!state.loggedInUser || state.loggedInUser.role !== 'tenant') {
      return;
    }

    await loadComplaints();
    renderTenantComplaints();
    renderTenantComplaintBox();

  const tenant = DB.tenants.find(t => t.id === state.loggedInUser.id) || {
    name: state.loggedInUser.full_name || state.loggedInUser.username,
    email: state.loggedInUser.email,
    room: state.loggedInUser.room_no || '—',
    floor: state.loggedInUser.floor_no || '—',
    rent: 0,
    status: 'Active',
    leaseStart: '',
    leaseEnd: ''
  };

  const heroName = document.querySelector('#page-tenant .th-content h1 span');
  const heroDetails = document.querySelector('#page-tenant .th-content p');
  const aptRoom = document.querySelector('.aih-room');
  const aptDetail = document.querySelector('.aih-detail');
  const rentDue = document.querySelector('.dct-amount');
  const dueMonth = document.querySelector('.dct-month');
  const dueWarning = document.querySelector('.dct-warning');

  if (heroName) heroName.textContent = tenant.name || state.loggedInUser.username;
  if (heroDetails) heroDetails.textContent = `Room ${tenant.room} · Floor ${tenant.floor} · 2BHK`;
  if (aptRoom) aptRoom.textContent = `Room ${tenant.room}`;
  if (aptDetail) aptDetail.textContent = `Floor ${tenant.floor} · 2BHK · 980 sq ft · Your Building`;
  if (rentDue) rentDue.textContent = tenant.rent ? `₹${tenant.rent}` : '₹0';
  if (dueMonth) dueMonth.textContent = 'This month';
  if (dueWarning) dueWarning.textContent = '⚠️ Maintenance check pending';

  renderNotices('tenant-notice-list');
  // ensure tenant panel visible
  tenantNav('home', null);
  } catch (error) {
    console.error('Error in renderTenantData:', error);
    // Continue with basic rendering even if data loading fails
    renderNotices('tenant-notice-list');
    tenantNav('home', null);
  }
}


function animateCounters() {
  document.querySelectorAll('.kpi-num[data-count]').forEach(el => {
    const target = parseInt(el.dataset.count);
    let current = 0;
    const step = Math.ceil(target / 40);
    const timer = setInterval(() => {
      current = Math.min(current + step, target);
      el.textContent = current.toLocaleString();
      if (current >= target) clearInterval(timer);
    }, 30);
  });
}


function renderOverviewComplaints() {
  const el = document.getElementById('overview-complaints');
  if (!el) return;
  el.innerHTML = DB.complaints.map(c => {
    const priorityClass = c.priority === 'high' ? 'urgent' : 'pending';
    const priorityIcon = c.priority === 'high' ? '🚨' : '🔧';
    const dateStr = new Date(c.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    return `
      <div class="cq-item ${priorityClass}">
        <div class="cq-icon">${priorityIcon}</div>
        <div class="cq-body">
          <div class="cq-issue">Room ${c.room_no} · ${c.title}</div>
          <div class="cq-sub">${c.raised_by} · ${dateStr}</div>
        </div>
        <button class="resolve-btn" onclick="resolveComplaint(this,${c.id})">✓ Resolve</button>
      </div>
    `;
  }).join('');
}


function renderFloorList() {
  const el = document.getElementById('floor-list');
  if (!el) return;
  el.innerHTML = [1,2,3,4].map(f => {
    const count = DB.rooms.filter(r => r.floor === f).length;
    const occ   = DB.rooms.filter(r => r.floor === f && r.occupied).length;
    return `
      <div class="floor-item" onclick="selectFloor(${f},this)">
        <div>
          <div>Floor ${f}</div>
          <div class="fi-count">${occ}/${count} occupied</div>
        </div>
        <span style="font-size:11px">${f === 1 ? 'Ground+1' : 'Floor ' + f}</span>
      </div>
    `;
  }).join('');
}


function selectFloor(floor, el) {
  state.selectedFloor = floor;
  document.querySelectorAll('.floor-item').forEach(f => f.classList.remove('active'));
  if (el) el.classList.add('active');

  const head = document.getElementById('rg-head');
  if (head) head.textContent = `Floor ${floor} — Rooms (click any room to view tenant)`;

  const rooms = DB.rooms.filter(r => r.floor === floor);
  const grid  = document.getElementById('rooms-grid');
  if (!grid) return;

  grid.innerHTML = rooms.map(r => {
    const cls = r.hasComplaint ? 'has-complaint' : (r.occupied ? 'occupied' : 'vacant');
    const icon = r.hasComplaint ? '⚠️' : (r.occupied ? '' : '🔓');
    return `
      <div class="room-box ${cls}" onclick="openTenantDetail('${r.room}')">
        <div class="rb-num">${r.room}</div>
        <div class="rb-status">${r.occupied ? r.type : 'VACANT'}</div>
        ${icon ? `<div style="font-size:10px;margin-top:2px">${icon}</div>` : ''}
      </div>
    `;
  }).join('');


  renderComplaintFeed(floor);
}


function renderComplaintFeed(floorFilter) {
  const el = document.getElementById('complaint-feed');
  if (!el) return;
  let complaints = DB.complaints;
  if (floorFilter) complaints = complaints.filter(c => c.floor_no === floorFilter);

  el.innerHTML = complaints.length ? complaints.map(c => {
    const priorityClass = c.priority === 'high' ? 'urgent' : 'pending';
    const dateStr = new Date(c.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    const priorityDisplay = c.priority ? c.priority.charAt(0).toUpperCase() + c.priority.slice(1) : 'Medium';
    return `
      <div class="cq-item ${priorityClass}">
        <div class="cq-icon">🔧</div>
        <div class="cq-body">
          <div class="cq-issue">Room ${c.room_no} · ${c.title}</div>
          <div class="cq-sub">${c.raised_by} · ${dateStr} · <span class="badge ${priorityClass === 'urgent' ? 'red' : 'orange'}">${priorityDisplay}</span></div>
        </div>
        <button class="resolve-btn" onclick="resolveComplaint(this,${c.id})">✓ Resolve</button>
      </div>
    `;
  }).join('') : '<div class="empty-state"><div class="es-icon">✅</div><div class="es-text">No complaints for this floor</div></div>';
}


function openTenantDetail(roomNum) {
  const tenant = DB.tenants.find(t => t.room === roomNum);
  const panel = document.getElementById('panel-tenant-detail');

  document.querySelectorAll('#page-admin .panel').forEach(p => p.classList.remove('active'));
  panel.classList.add('active');

  if (tenant) {
    state.currentTenant = tenant;
    document.getElementById('td-room-title').textContent = `Room ${tenant.room} · ${tenant.name}`;
    document.getElementById('td-avatar').textContent = tenant.name.split(' ').map(n=>n[0]).join('');
    document.getElementById('td-name').textContent = tenant.name;
    document.getElementById('td-unit').textContent = `Room ${tenant.room} · Floor ${tenant.floor}`;
    document.getElementById('td-status-badge').textContent = tenant.status;
    document.getElementById('td-status-badge').className = `badge ${tenant.status === 'Active' ? 'green' : tenant.status === 'Overdue' ? 'red' : 'orange'}`;
    document.getElementById('td-phone').textContent = tenant.phone;
    document.getElementById('td-email').textContent = tenant.email;
    document.getElementById('td-type').textContent = tenant.type;
    document.getElementById('td-area').textContent = tenant.area + ' sq ft';
    document.getElementById('td-rent').textContent = '₹' + tenant.rent.toLocaleString();
    document.getElementById('td-ownership').textContent = tenant.ownership;
    document.getElementById('td-lease-start').textContent = formatDate(tenant.leaseStart);
    document.getElementById('td-lease-end').textContent = formatDate(tenant.leaseEnd);
    document.getElementById('td-pay-amount').textContent = '₹' + tenant.rent.toLocaleString();

    const complaints = DB.complaints.filter(c => c.room === roomNum);
    const cl = document.getElementById('td-complaints-list');
    if (cl) cl.innerHTML = complaints.length ? complaints.map(c => `
      <div class="cq-item ${c.priority === 'Urgent' ? 'urgent' : 'pending'}">
        <div class="cq-icon">🔧</div>
        <div class="cq-body">
          <div class="cq-issue">${c.issue}</div>
          <div class="cq-sub">${c.date} · ${c.category}</div>
        </div>
        <button class="resolve-btn" onclick="resolveComplaint(this,${c.id})">✓ Resolve</button>
      </div>
    `).join('') : '<div class="empty-state" style="padding:20px"><div class="es-icon" style="font-size:28px">✅</div><div class="es-text">No open complaints</div></div>';
  } else {
    document.getElementById('td-room-title').textContent = `Room ${roomNum} — Vacant`;
    document.getElementById('td-name').textContent = 'No tenant assigned';
    document.getElementById('td-unit').textContent = `Room ${roomNum}`;
  }
}


function renderTenantTable() {
  const tbody = document.getElementById('tenant-tbody');
  if (!tbody) return;
  tbody.innerHTML = DB.tenants.map(t => `
    <tr>
      <td>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="width:34px;height:34px;border-radius:8px;background:linear-gradient(135deg,${colorFor(t.id)});display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:#fff">
            ${t.name.split(' ').map(n=>n[0]).join('')}
          </div>
          <div>
            <div style="font-weight:700;color:var(--navy)">${t.name}</div>
            <div style="font-size:11px;color:var(--slate)">${t.email}</div>
          </div>
        </div>
      </td>
      <td><code style="font-family:var(--font-mono);font-size:12px">${t.room}</code></td>
      <td>Floor ${t.floor}</td>
      <td>${t.type}</td>
      <td style="font-weight:700;color:var(--teal)">₹${t.rent.toLocaleString()}</td>
      <td>${formatDate(t.leaseEnd)}</td>
      <td><span class="badge ${t.status === 'Active' ? 'green' : t.status === 'Overdue' ? 'red' : t.status === 'New' ? 'blue' : 'orange'}">${t.status}</span></td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="icon-btn" style="padding:6px 10px;font-size:12px" onclick="openTenantDetail('${t.room}')">View</button>
          <button class="icon-btn" style="padding:6px 10px;font-size:12px;background:var(--bg);color:var(--slate);border:1px solid var(--border)" onclick="openModal('modal-edit-tenant')">✏️</button>
          <button class="icon-btn danger" style="padding:6px 10px;font-size:12px" onclick="openModal('modal-delete-tenant')">🗑</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function filterTenants(query) {
  const rows = document.querySelectorAll('#tenant-tbody tr');
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(query.toLowerCase()) ? '' : 'none';
  });
}


function renderComplaintTable() {
  const tbody = document.getElementById('complaint-tbody');
  if (!tbody) return;
  tbody.innerHTML = DB.complaints.map(c => {
    const room = c.room_no || c.room || '—';
    const floor = c.floor_no || c.floor || '—';
    const tenant = c.raised_by || c.tenant || '—';
    const issue = c.title || c.issue || '—';
    const date = c.created_at || c.date || '—';
    const priority = c.priority ? c.priority.charAt(0).toUpperCase() + c.priority.slice(1) : 'Medium';

    return `
    <tr id="complaint-row-${c.id}">
      <td><code style="font-family:var(--font-mono);font-size:13px">${room}</code></td>
      <td>Floor ${floor}</td>
      <td style="font-weight:600;color:var(--navy)">${tenant}</td>
      <td>${issue}</td>
      <td>${date}</td>
      <td><span class="badge ${priority === 'High' ? 'red' : priority === 'Medium' ? 'orange' : 'blue'}">${priority}</span></td>
      <td><span class="badge ${c.status === 'Open' ? 'red' : c.status === 'In Progress' ? 'orange' : 'blue'}" id="cstatus-${c.id}">${c.status}</span></td>
      <td>
        <button class="resolve-btn" id="cresolve-${c.id}" onclick="resolveComplaint(this,${c.id})">✓ Resolve</button>
      </td>
    </tr>
  `;
  }).join('');
}

function filterComplaintsByFloor(floor) {
  // Update the floor filter dropdown
  const floorSelect = document.getElementById('floor-filter');
  if (floorSelect) {
    floorSelect.value = floor || '';
  }
  // Reload complaints with new filter
  filterComplaints();
}

function filterComplaints() {
  const timeFilter = document.getElementById('time-filter')?.value || 'all';
  const floorFilter = document.getElementById('floor-filter')?.value || '';
  
  // Reload complaints with filters
  loadComplaints(timeFilter, floorFilter);
}


async function resolveComplaint(btn, id) {
  if (!state.loggedInUser || state.loggedInUser.role !== 'admin') {
    showToast('Unauthorized action', 'error');
    return;
  }

  try {
    const response = await fetch('/api/complaints/update-status/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: state.loggedInUser.id,
        complaint_id: id,
        status: 'Closed'
      })
    });
    const data = await response.json();

    if (data.status === 'success') {
      // Update UI
      btn.textContent = '✓ Resolved';
      btn.classList.add('resolved');
      btn.disabled = true;

      const badge = document.getElementById('cstatus-' + id);
      if (badge) { badge.className = 'badge blue'; badge.textContent = 'Closed'; }

      btn.closest('.cq-item') && btn.closest('.cq-item').style.setProperty('opacity', '0.5');
      showToast('Complaint marked as resolved ✅', 'success');

      // Update sidebar badge
      const badge2 = document.getElementById('sidebar-complaint-badge');
      if (badge2) {
        const n = parseInt(badge2.textContent) - 1;
        badge2.textContent = Math.max(0, n);
        if (n <= 0) {
          badge2.style.display = 'none';
        }
      }

      // Reload complaints to update the table with current filters
      const timeFilter = document.getElementById('time-filter')?.value || 'all';
      const floorFilter = document.getElementById('floor-filter')?.value || '';
      await loadComplaints(timeFilter, floorFilter);
    } else {
      showToast(data.message, 'error');
    }
  } catch (error) {
    console.error('Error resolving complaint:', error);
    showToast('Error resolving complaint', 'error');
  }
}


function renderNotices(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = DB.notices.map(n => `
    <div class="notice-item ${n.type}">
      <div class="notice-icon">${n.type === 'warn' ? '⚠️' : n.type === 'urgent' ? '🚨' : '📢'}</div>
      <div>
        <div class="notice-title">${n.title}</div>
        <div class="notice-body">${n.body}</div>
        <div class="notice-date">${n.date}</div>
      </div>
    </div>
  `).join('');
}


function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = 'flex';
  requestAnimationFrame(() => el.classList.add('open'));
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  setTimeout(() => { el.style.display = 'none'; }, 300);
}


document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
    setTimeout(() => { e.target.style.display = 'none'; }, 300);
  }
});


document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => {
      m.classList.remove('open');
      setTimeout(() => { m.style.display = 'none'; }, 300);
    });
  }
  if (e.key === 'Enter' && document.getElementById('page-auth').classList.contains('active')) {
    doLogin();
  }
});


function selectPayMethod(el, method) {
  document.querySelectorAll('.pm-opt').forEach(o => o.classList.remove('active'));
  el.classList.add('active');
}

async function submitComplaint() {
  // Get form data
  const titleInput = document.querySelector('.complaint-form-mini .mini-input[type="text"]');
  const categorySelect = document.querySelector('.complaint-form-mini .field-group:nth-child(2) select');
  const prioritySelect = document.querySelector('.complaint-form-mini .field-group:nth-child(3) select');
  const descriptionTextarea = document.querySelector('.complaint-form-mini .mini-textarea');

  const title = titleInput.value.trim();
  const category = categorySelect.value.replace('Category: ', '');
  const priorityValue = prioritySelect.value.replace('Priority: ', '').toLowerCase();
  const description = descriptionTextarea.value.trim();

  // Map priority display to model values
  const priorityMap = {
    'low': 'low',
    'medium': 'medium',
    'high (urgent)': 'high'
  };
  const priority = priorityMap[priorityValue] || 'medium';

  if (!title || !description) {
    showToast('Please fill in both title and description', 'error');
    return;
  }

  if (!state.loggedInUser || state.loggedInUser.role !== 'tenant') {
    showToast('Only tenants can submit complaints', 'error');
    return;
  }

  const complaintData = {
    user_id: state.loggedInUser.id,
    full_name: state.loggedInUser.full_name || state.loggedInUser.username,
    floor_no: state.loggedInUser.floor_no,
    room_no: state.loggedInUser.room_no,
    title,
    category,
    priority,
    description
  };

  try {
    const response = await fetch('/api/complaints/raise/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(complaintData)
    });
    const data = await response.json();
    if (data.status === 'success') {
      showToast('Complaint submitted successfully.', 'success');
      closeModal('modal-complaint');
      await loadComplaints();
      renderTenantComplaints();
      return;
    }
    showToast(data.message || 'Failed to submit complaint', 'error');
  } catch (error) {
    console.error('Error submitting complaint:', error);
    showToast('Network error. Please try again.', 'error');
  }
}


function showToast(msg, type='info') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.classList.remove('show'); }, 3500);
}


function formatDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
}

function colorFor(id) {
  const palettes = [
    '#0ea5a0,#06b6d4', '#f97316,#fb923c', '#8b5cf6,#a78bfa',
    '#ef4444,#f87171', '#10b981,#34d399', '#3b82f6,#60a5fa'
  ];
  return palettes[id % palettes.length];
}


const observer = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.style.opacity = '1';
      e.target.style.transform = 'translateY(0)';
      observer.unobserve(e.target);
    }
  });
}, { threshold: 0.1 });

function observeElements() {
  document.querySelectorAll('.feat-card, .kpi-card, .act-item, .floor-item, .notice-item').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
    observer.observe(el);
  });
}


document.addEventListener('DOMContentLoaded', () => {
  observeElements();

  initComplaintSidebarBadge();


  document.querySelectorAll('.feat-card').forEach((c, i) => {
    c.style.transitionDelay = (i * 0.07) + 's';
  });


  document.querySelectorAll('.cta-main, .auth-submit-btn, .pay-now-btn, .icon-btn, .pill-btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      const ripple = document.createElement('span');
      const rect = this.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      ripple.style.cssText = `
        position:absolute;width:${size}px;height:${size}px;
        left:${e.clientX-rect.left-size/2}px;
        top:${e.clientY-rect.top-size/2}px;
        background:rgba(255,255,255,0.3);border-radius:50%;
        transform:scale(0);animation:rippleAnim 0.5s ease forwards;
        pointer-events:none;
      `;
      this.style.position = 'relative';
      this.style.overflow = 'hidden';
      this.appendChild(ripple);
      setTimeout(() => ripple.remove(), 500);
    });
  });


  const style = document.createElement('style');
  style.textContent = `@keyframes rippleAnim { to { transform:scale(2.5); opacity:0; } }`;
  document.head.appendChild(style);
});

// Complaint functions
async function loadComplaints(timeFilter = 'all', floorFilter = '') {
  if (!state.loggedInUser) return;
  try {
    let url = `/api/complaints/?user_id=${state.loggedInUser.id}&role=${state.loggedInUser.role}`;
    if (timeFilter && timeFilter !== 'all') {
      url += `&time_filter=${timeFilter}`;
    }
    if (floorFilter) {
      url += `&floor_filter=${floorFilter}`;
    }
    
    const response = await fetch(url);
    const data = await response.json();
    if (data.status === 'success') {
      DB.complaints = data.complaints;
      const openCount = DB.complaints.filter(c => c.status !== 'Closed').length;
      updateComplaintSidebarBadge(openCount);
      
      // Re-render all complaint displays
      renderOverviewComplaints();
      renderComplaintFeed();
      renderComplaintTable();
    }
  } catch (error) {
    console.error('Error loading complaints:', error);
    // Don't throw, just log
  }
}

function updateComplaintSidebarBadge(count) {
  const badge = document.getElementById('sidebar-complaint-badge');
  if (!badge) return;

  if (count > 0) {
    badge.textContent = count;
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

async function fetchOpenComplaintCount() {
  if (!state.loggedInUser) {
    updateComplaintSidebarBadge(0);
    return 0;
  }

  try {
    const response = await fetch(`/api/complaints/?user_id=${state.loggedInUser.id}&role=${state.loggedInUser.role}`);
    const data = await response.json();
    if (data.status !== 'success' || !Array.isArray(data.complaints)) {
      updateComplaintSidebarBadge(0);
      return 0;
    }

    const openCount = data.complaints.filter(c => String(c.status).toLowerCase() === 'open').length;
    updateComplaintSidebarBadge(openCount);
    return openCount;
  } catch (error) {
    console.error('Error fetching open complaint count:', error);
    updateComplaintSidebarBadge(0);
    return 0;
  }
}

function initComplaintSidebarBadge() {
  fetchOpenComplaintCount();
  setInterval(fetchOpenComplaintCount, 10000);
}

async function raiseComplaint(title, description) {
  if (!state.loggedInUser || state.loggedInUser.role !== 'tenant') return;
  try {
    const response = await fetch('/api/complaints/raise/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: state.loggedInUser.id,
        title,
        description
      })
    });
    const data = await response.json();
    if (data.status === 'success') {
      showToast('Complaint raised successfully!', 'success');
      await loadComplaints(); // Wait for complaints to load
      renderTenantComplaints(); // Then render them
      closeModal('modal-new-complaint');
      // Clear form
      document.querySelector('#modal-new-complaint input[placeholder*="Brief description"]').value = '';
      document.querySelector('#modal-new-complaint textarea').value = '';
    } else {
      showToast(data.message, 'error');
    }
  } catch (error) {
    console.error('Error raising complaint:', error);
    showToast('Error raising complaint', 'error');
  }
}

async function loadMembers() {
  if (!state.loggedInUser || state.loggedInUser.role !== 'admin') return;
  try {
    const response = await fetch(`/api/members/?user_id=${state.loggedInUser.id}`);
    const data = await response.json();
    if (data.status === 'success') {
      DB.members = data.members;
    }
  } catch (error) {
    console.error('Error loading members:', error);
    // Don't throw, just log
  }
}

async function assignComplaint(complaintId, memberId) {
  if (!state.loggedInUser || state.loggedInUser.role !== 'admin') return;
  try {
    const response = await fetch('/api/complaints/assign/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: state.loggedInUser.id,
        complaint_id: complaintId,
        member_id: memberId
      })
    });
    const data = await response.json();
    if (data.status === 'success') {
      showToast('Complaint assigned successfully!', 'success');
      await loadComplaints(); // Wait for complaints to reload
      renderComplaintTable(); // Then re-render the table
    } else {
      showToast(data.message, 'error');
    }
  } catch (error) {
    console.error('Error assigning complaint:', error);
    showToast('Error assigning complaint', 'error');
  }
}

function renderTenantComplaints() {
  const tbody = document.querySelector('#tpanel-maintenance tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  DB.complaints.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="td-bold">${c.title}</td>
      <td>Maintenance</td>
      <td>${c.created_at}</td>
      <td><span class="badge ${c.status === 'pending' ? 'orange' : c.status === 'assigned' ? 'blue' : 'green'}">${c.status}</span></td>
      <td><span class="badge ${c.status === 'resolved' ? 'green' : 'orange'}">${c.status}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderTenantComplaintBox() {
  const container = document.querySelector('.my-complaints');
  if (!container) return;

  // Get tenant's complaints
  const tenantComplaints = DB.complaints.filter(c => c.raised_by_id === state.loggedInUser.id);

  // Keep the header
  const header = container.querySelector('.mc-head');
  container.innerHTML = '';
  if (header) container.appendChild(header);

  if (tenantComplaints.length === 0) {
    const emptyItem = document.createElement('div');
    emptyItem.className = 'mc-item';
    emptyItem.innerHTML = `
      <div class="mc-icon">📝</div>
      <div><div class="mc-issue">No complaints yet</div><div class="mc-sub">Submit your first complaint above</div></div>
    `;
    container.appendChild(emptyItem);
    return;
  }

  // Sort by creation date (newest first)
  tenantComplaints.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  tenantComplaints.forEach(complaint => {
    const item = document.createElement('div');
    item.className = `mc-item ${complaint.status}`;

    // Choose icon based on status
    let icon = '⏳';
    if (complaint.status === 'resolved' || complaint.status === 'closed') icon = '✅';
    else if (complaint.status === 'in_progress') icon = '🔧';
    else if (complaint.status === 'assigned') icon = '👤';

    // Format date
    const date = new Date(complaint.created_at).toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric'
    });

    // Priority color
    const priorityClass = complaint.priority === 'high' ? 'red' :
                         complaint.priority === 'low' ? 'blue' : 'orange';

    item.innerHTML = `
      <div class="mc-icon">${icon}</div>
      <div>
        <div class="mc-issue">${complaint.title}</div>
        <div class="mc-sub">Submitted ${date} · ${complaint.status.replace('_', ' ')}</div>
      </div>
      <span class="badge ${priorityClass}">${complaint.priority}</span>
    `;

    container.appendChild(item);
  });
}

function renderComplaintTable() {
  const tbody = document.querySelector('#complaint-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  DB.complaints.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${c.room_no}</td>
      <td>${c.floor_no}</td>
      <td>${c.raised_by}</td>
      <td>${c.title}</td>
      <td>${c.created_at}</td>
      <td>${c.priority ? c.priority.charAt(0).toUpperCase() + c.priority.slice(1) : 'Medium'}</td>
      <td><span class="badge ${c.status === 'pending' ? 'orange' : c.status === 'assigned' ? 'blue' : 'green'}">${c.status}</span></td>
      <td>
        ${c.status === 'pending' ? `<select onchange="assignComplaint(${c.id}, this.value)">
          <option value="">Assign to...</option>
          ${DB.members ? DB.members.map(m => `<option value="${m.id}">${m.name}</option>`).join('') : ''}
        </select>` : c.assigned_to || 'Unassigned'}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Handle new complaint submission
document.addEventListener('DOMContentLoaded', () => {
  const submitBtn = document.querySelector('#modal-new-complaint .pill-btn.solid');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      const title = document.querySelector('#modal-new-complaint input[placeholder*="Brief description"]').value;
      const description = document.querySelector('#modal-new-complaint textarea').value;
      if (title && description) {
        raiseComplaint(title, description);
      } else {
        showToast('Please fill in all fields', 'warning');
      }
    });
  }
});

