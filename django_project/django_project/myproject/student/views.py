from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.contrib.auth.hashers import make_password, check_password
import json
from .models import User, Member, Complaint
from django.utils import timezone

try:
    import openpyxl
except ImportError:
    openpyxl = None

@csrf_exempt
def login_view(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({"status": "error", "message": "Invalid JSON"})

        username = data.get("username", "").strip()
        password = data.get("password", "").strip()

        if not username or not password:
            return JsonResponse({"status": "error", "message": "Username and password required"})

        try:
            user = User.objects.get(username=username)
            if check_password(password, user.password):
                # Validate and sanitize role
                user_role = (user.role or 'admin').lower().strip()
                if user_role not in ['admin', 'tenant']:
                    user_role = 'admin'  # Default to admin if invalid
                
                return JsonResponse({
                    "status": "success",
                    "user_id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "role": user_role,
                    "full_name": user.full_name,
                    "floor_no": user.floor_no,
                    "room_no": user.room_no
                })
            else:
                return JsonResponse({"status": "error", "message": "Invalid credentials"})
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Invalid credentials"})

    return JsonResponse({"status": "error", "message": "POST method required"})


@csrf_exempt
def signup_view(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({"status": "error", "message": "Invalid JSON"})

        username = data.get("username", "").strip()
        email = data.get("email", "").strip()
        password = data.get("password", "").strip()
        full_name = data.get("full_name", "").strip()
        phone = data.get("phone", "").strip()
        role = data.get("role", "admin").strip()
        floor_no = data.get("floor_no")
        room_no = data.get("room_no", "").strip()

        # Validation
        if not username or not email or not password or not full_name:
            return JsonResponse({"status": "error", "message": "Username, email, password, and full name are required"})

        if len(password) < 6:
            return JsonResponse({"status": "error", "message": "Password must be at least 6 characters long"})

        # Validate role
        if role not in ['admin', 'tenant']:
            return JsonResponse({"status": "error", "message": "Invalid role. Must be 'admin' or 'tenant'"})

        # For tenants, require floor and room
        if role == 'tenant':
            if floor_no is None or not room_no:
                return JsonResponse({"status": "error", "message": "Floor number and room number are required for tenants"})
            try:
                floor_no = int(floor_no)
            except (ValueError, TypeError):
                return JsonResponse({"status": "error", "message": "Floor number must be a valid number"})

        # Check if user already exists
        if User.objects.filter(username=username).exists():
            return JsonResponse({"status": "error", "message": "Username already taken"})

        if User.objects.filter(email=email).exists():
            return JsonResponse({"status": "error", "message": "Email already registered"})

        try:
            # Hash the password
            hashed_password = make_password(password)

            # Create new user
            user = User.objects.create(
                username=username,
                email=email,
                password=hashed_password,  # Store hashed password
                full_name=full_name,
                phone=phone,
                role=role,
                floor_no=floor_no if role == 'tenant' else None,
                room_no=room_no if role == 'tenant' else ""
            )

            return JsonResponse({
                "status": "success",
                "message": "Account created successfully",
                "user_id": user.id,
                "username": user.username,
                "role": user.role
            })
        except Exception as e:
            return JsonResponse({"status": "error", "message": f"Account creation failed: {str(e)}"})

    return JsonResponse({"status": "error", "message": "POST method required"})


def tenants_list(request):
    if request.method != 'GET':
        return JsonResponse({"status": "error", "message": "GET method required"}, status=405)

    tenants = User.objects.filter(role='tenant').values(
        'id', 'username', 'full_name', 'email', 'phone', 'floor_no', 'room_no'
    )
    # For backward compatibility with existing UI fields
    data = []
    for t in tenants:
        data.append({
            'id': t['id'],
            'name': t['full_name'] or t['username'],
            'email': t['email'],
            'phone': t['phone'],
            'room': t['room_no'] or '',
            'floor': t['floor_no'] or '',
            'type': 'N/A',
            'rent': 0,
            'ownership': '',
            'leaseStart': '',
            'leaseEnd': '',
            'status': 'Active',
        })
    return JsonResponse({"status": "success", "tenants": data})


@csrf_exempt
def import_tenants_from_excel(request):
    if request.method != 'POST':
        return JsonResponse({"status": "error", "message": "POST method required"}, status=405)

    if openpyxl is None:
        return JsonResponse({"status": "error", "message": "openpyxl is not installed. pip install openpyxl"}, status=500)

    if 'file' not in request.FILES:
        return JsonResponse({"status": "error", "message": "No file uploaded"}, status=400)

    file = request.FILES['file']
    try:
        wb = openpyxl.load_workbook(file, read_only=True)
        ws = wb.active
    except Exception as e:
        return JsonResponse({"status": "error", "message": f"Cannot read Excel file: {str(e)}"}, status=400)

    rows = list(ws.iter_rows(values_only=True))
    if len(rows) < 2:
        return JsonResponse({"status": "error", "message": "Excel file must contain header row and at least one data row"}, status=400)

    headers = [str(x).strip().lower() if x is not None else '' for x in rows[0]]
    required = ['username', 'email']
    for field in required:
        if field not in headers:
            return JsonResponse({"status": "error", "message": f"Missing required column: {field}"}, status=400)

    imported = 0
    skipped = 0
    errors = []
    for row_index, row in enumerate(rows[1:], start=2):
        try:
            data = {headers[i]: (row[i] if i < len(row) else None) for i in range(len(headers))}
            username = str(data.get('username') or '').strip()
            email = str(data.get('email') or '').strip()
            full_name = str(data.get('full_name') or '').strip()
            phone = str(data.get('phone') or '').strip()
            room_no = str(data.get('room_no') or '').strip()
            floor_no_raw = data.get('floor_no')
            password = str(data.get('password') or 'tenant123').strip()
            if not username or not email:
                skipped += 1
                errors.append(f"Row {row_index}: missing username/email")
                continue

            if User.objects.filter(username=username).exists() or User.objects.filter(email=email).exists():
                skipped += 1
                errors.append(f"Row {row_index}: user already exists")
                continue

            floor_no = None
            if floor_no_raw is not None and str(floor_no_raw).strip() != '':
                try:
                    floor_no = int(floor_no_raw)
                except (ValueError, TypeError):
                    floor_no = None

            User.objects.create(
                username=username,
                email=email,
                password=password,
                full_name=full_name,
                phone=phone,
                role='tenant',
                floor_no=floor_no,
                room_no=room_no,
            )
            imported += 1
        except Exception as err:
            skipped += 1
            errors.append(f"Row {row_index}: {str(err)}")

    result = {
        "status": "success",
        "message": f"Imported {imported} tenants, skipped {skipped}",
        "imported": imported,
        "skipped": skipped,
        "errors": errors,
    }
    return JsonResponse(result)


def home(request):
    from django.shortcuts import render
    return render(request, 'index.html')

@csrf_exempt
def raise_complaint(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({"status": "error", "message": "Invalid JSON"})

        user_id = data.get("user_id")
        title = data.get("title", "").strip()
        description = data.get("description", "").strip()
        priority = data.get("priority", "medium").strip()

        if not user_id or not title or not description:
            return JsonResponse({"status": "error", "message": "User ID, title, and description required"})

        # Validate priority
        if priority not in ['low', 'medium', 'high']:
            priority = 'medium'

        try:
            user = User.objects.get(id=user_id, role='tenant')
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Invalid tenant user"})

        complaint = Complaint.objects.create(
            title=title,
            description=description,
            raised_by=user,
            priority=priority
        )

        return JsonResponse({
            "status": "success",
            "complaint_id": complaint.id,
            "message": "Complaint raised successfully"
        })

    return JsonResponse({"status": "error", "message": "POST method required"})

@csrf_exempt
def get_complaints(request):
    if request.method == "GET":
        user_id = request.GET.get("user_id")
        role = request.GET.get("role")
        time_filter = request.GET.get("time_filter", "all")  # all, today, week, month
        floor_filter = request.GET.get("floor_filter")  # specific floor number or None

        if not user_id or not role:
            return JsonResponse({"status": "error", "message": "User ID and role required"})

        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Invalid user"})

        # Base queryset
        complaints = Complaint.objects.all()

        # Apply time filtering
        from datetime import datetime, timedelta
        now = datetime.now()
        
        if time_filter == "today":
            today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            complaints = complaints.filter(created_at__gte=today_start)
        elif time_filter == "week":
            week_start = now - timedelta(days=7)
            complaints = complaints.filter(created_at__gte=week_start)
        elif time_filter == "month":
            month_start = now - timedelta(days=30)
            complaints = complaints.filter(created_at__gte=month_start)

        # Apply floor filtering if specified
        if floor_filter and floor_filter.isdigit():
            complaints = complaints.filter(raised_by__floor_no=int(floor_filter))

        if role == 'tenant':
            complaints = complaints.filter(raised_by=user).order_by('-created_at')
        elif role == 'admin':
            # Show all complaints for admin, ordered with:
            # 1. Not resolved (Open, In Progress) first, sorted by priority (High → Medium → Low)
            # 2. Resolved (Closed) at the bottom
            from django.db.models import Case, When, Value, IntegerField
            complaints = complaints.annotate(
                status_order=Case(
                    When(status='Closed', then=Value(2)),  # Resolved last
                    default=Value(1),  # Not resolved first
                    output_field=IntegerField(),
                ),
                priority_order=Case(
                    When(priority='high', then=Value(1)),    # High priority first
                    When(priority='medium', then=Value(2)),  # Medium priority second
                    When(priority='low', then=Value(3)),     # Low priority last
                    default=Value(2),  # Default to medium
                    output_field=IntegerField(),
                )
            ).order_by('status_order', 'priority_order', '-created_at')
        else:
            return JsonResponse({"status": "error", "message": "Unauthorized"})

        complaints_data = []
        for c in complaints:
            complaints_data.append({
                "id": c.id,
                "title": c.title,
                "description": c.description,
                "status": c.status,
                "priority": c.priority,
                "created_at": c.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                "assigned_to": c.assigned_to.name if c.assigned_to else None,
                "raised_by": c.raised_by.full_name or c.raised_by.username,
                "raised_by_id": c.raised_by.id,
                "floor_no": c.raised_by.floor_no,
                "room_no": c.raised_by.room_no,
            })

        return JsonResponse({
            "status": "success",
            "complaints": complaints_data
        })

    return JsonResponse({"status": "error", "message": "GET method required"})

@csrf_exempt
def assign_complaint(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({"status": "error", "message": "Invalid JSON"})

        user_id = data.get("user_id")
        complaint_id = data.get("complaint_id")
        member_id = data.get("member_id")

        if not user_id or not complaint_id or not member_id:
            return JsonResponse({"status": "error", "message": "User ID, complaint ID, and member ID required"})

        try:
            user = User.objects.get(id=user_id, role='admin')
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Unauthorized"})

        try:
            complaint = Complaint.objects.get(id=complaint_id)
        except Complaint.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Complaint not found"})

        try:
            member = Member.objects.get(id=member_id)
        except Member.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Member not found"})

        complaint.assigned_to = member
        complaint.status = 'assigned'
        complaint.save()

        return JsonResponse({
            "status": "success",
            "message": "Complaint assigned successfully"
        })

    return JsonResponse({"status": "error", "message": "POST method required"})

@csrf_exempt
def get_members(request):
    if request.method == "GET":
        user_id = request.GET.get("user_id")

        if not user_id:
            return JsonResponse({"status": "error", "message": "User ID required"})

        try:
            user = User.objects.get(id=user_id, role='admin')
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Unauthorized"})

        members = Member.objects.filter(is_active=True)
        members_data = []
        for m in members:
            members_data.append({
                "id": m.id,
                "name": m.name,
                "email": m.email,
                "role": m.role,
            })

        return JsonResponse({
            "status": "success",
            "members": members_data
        })

    return JsonResponse({"status": "error", "message": "GET method required"})

@csrf_exempt
def update_complaint_status(request):
    if request.method == "POST":
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({"status": "error", "message": "Invalid JSON"})

        user_id = data.get("user_id")
        complaint_id = data.get("complaint_id")
        new_status = data.get("status", "").strip()

        if not user_id or not complaint_id or not new_status:
            return JsonResponse({"status": "error", "message": "User ID, complaint ID, and status required"})

        try:
            user = User.objects.get(id=user_id, role='admin')
        except User.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Unauthorized"})

        try:
            complaint = Complaint.objects.get(id=complaint_id)
        except Complaint.DoesNotExist:
            return JsonResponse({"status": "error", "message": "Complaint not found"})

        # Validate status - allow both model choices and actual database values
        valid_statuses = ['pending', 'assigned', 'in_progress', 'resolved', 'closed', 'Open', 'Closed', 'In Progress']
        if new_status not in valid_statuses:
            return JsonResponse({"status": "error", "message": "Invalid status"})

        complaint.status = new_status
        complaint.save()

        return JsonResponse({
            "status": "success",
            "message": f"Complaint status updated to {new_status}"
        })

    return JsonResponse({"status": "error", "message": "POST method required"})

