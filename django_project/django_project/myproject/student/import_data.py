import pandas as pd
from numbers_parser import Document
from student.models import User, Member, Complaint

# Load Numbers file
file_path = "student/Real Data apartment.numbers"
doc = Document(file_path)

# Read sheets manually
tenants_table = doc.sheets["Tenants"].tables[0]
members_table = doc.sheets["Members"].tables[0]
complaints_table = doc.sheets["Complaints"].tables[0]

# Get all rows
tenants_rows = list(tenants_table.rows())
members_rows = list(members_table.rows())
complaints_rows = list(complaints_table.rows())

# Extract headers
tenants_headers = [cell.value for cell in tenants_rows[0]] if tenants_rows else []
members_headers = [cell.value for cell in members_rows[0]] if members_rows else []
complaints_headers = [cell.value for cell in complaints_rows[0]] if complaints_rows else []

# Convert to lists of dicts (skip header row)
tenants_data = []
for row in tenants_rows[1:]:
    if row[0].value:  # Skip empty rows
        tenants_data.append({
            tenants_headers[i]: cell.value for i, cell in enumerate(row) if i < len(tenants_headers)
        })

members_data = []
for row in members_rows[1:]:
    if row[0].value:
        members_data.append({
            members_headers[i]: cell.value for i, cell in enumerate(row) if i < len(members_headers)
        })

complaints_data = []
for row in complaints_rows[1:]:
    if row[0].value:
        complaints_data.append({
            complaints_headers[i]: cell.value for i, cell in enumerate(row) if i < len(complaints_headers)
        })

# Convert to DataFrames for consistency
tenants_df = pd.DataFrame(tenants_data)
members_df = pd.DataFrame(members_data)
complaints_df = pd.DataFrame(complaints_data)

# Import Tenants (User model)
print("Importing tenants...")
imported_tenants = 0
skipped_tenants = 0
for _, row in tenants_df.iterrows():
    name = str(row.get("Name", "")).strip()
    email = str(row.get("Email", "")).strip()
    room = str(row.get("Room", "")).strip()
    floor = row.get("Floor")

    if not name or not email:
        skipped_tenants += 1
        continue

    # Check if tenant already exists by email
    existing_tenant = User.objects.filter(email=email).first()
    if existing_tenant:
        # Update existing tenant
        existing_tenant.full_name = name
        existing_tenant.floor_no = floor
        existing_tenant.room_no = room
        existing_tenant.save()
        skipped_tenants += 1
        continue

    # Use name as username, but make it unique
    username = name.lower().replace(" ", "_")
    base_username = username
    counter = 1
    while User.objects.filter(username=username).exists():
        username = f"{base_username}_{counter}"
        counter += 1

    try:
        User.objects.create(
            username=username,
            email=email,
            password="test123",
            full_name=name,
            phone="9999999999",
            role="tenant",
            floor_no=floor,
            room_no=room
        )
        imported_tenants += 1
    except Exception as e:
        print(f"Error importing tenant {name}: {e}")
        skipped_tenants += 1

print(f"Tenants: {imported_tenants} imported, {skipped_tenants} skipped")

# Import Members
print("Importing members...")
imported_members = 0
skipped_members = 0
for _, row in members_df.iterrows():
    name = str(row.get("Name", "")).strip()
    email = str(row.get("Email", "")).strip()
    phone = str(row.get("Phone", "")).strip()
    role = str(row.get("Role", "Maintenance Staff")).strip()

    if not name or not email:
        skipped_members += 1
        continue

    # Check if member already exists by email
    existing_member = Member.objects.filter(email=email).first()
    if existing_member:
        # Update existing member
        existing_member.name = name
        existing_member.phone = phone
        existing_member.role = role
        existing_member.save()
        skipped_members += 1
        continue

    try:
        Member.objects.create(
            name=name,
            email=email,
            phone=phone,
            role=role,
            is_active=True
        )
        imported_members += 1
    except Exception as e:
        print(f"Error importing member {name}: {e}")
        skipped_members += 1

print(f"Members: {imported_members} imported, {skipped_members} skipped")

# Import Complaints
print("Importing complaints...")
imported_complaints = 0
skipped_complaints = 0

# Get all tenant users for assigning complaints
tenant_users = list(User.objects.filter(role='tenant'))

for _, row in complaints_df.iterrows():
    issue = str(row.get("Issue", "")).strip()
    status = str(row.get("Status", "pending")).strip()
    
    if not issue or not tenant_users:
        skipped_complaints += 1
        continue
    
    # Assign to a random tenant
    import random
    raised_by = random.choice(tenant_users)
    
    try:
        Complaint.objects.create(
            title=issue,
            description=issue,
            status=status,
            raised_by=raised_by
        )
        imported_complaints += 1
    except Exception as e:
        print(f"Error importing complaint {issue}: {e}")
        skipped_complaints += 1

print(f"Complaints: {imported_complaints} imported, {skipped_complaints} skipped")

print("✅ Data Imported Successfully")