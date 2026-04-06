from django.contrib import admin
from .models import User, Member, Complaint

@admin.register(Complaint)
class ComplaintAdmin(admin.ModelAdmin):
    list_display = ('title', 'raised_by', 'priority', 'status', 'assigned_to', 'created_at')
    list_filter = ('status', 'priority', 'created_at')
    search_fields = ('title', 'description', 'raised_by__username')
    actions = ['assign_to_member']

    def assign_to_member(self, request, queryset):
        first_member = Member.objects.filter(is_active=True).first()
        if not first_member:
            self.message_user(request, "No active members available to assign.", level='warning')
            return
        updated_count = queryset.update(assigned_to=first_member, status='assigned')
        self.message_user(request, f"{updated_count} complaint(s) assigned to {first_member.name}.")
    assign_to_member.short_description = "Assign selected complaints to a member"

admin.site.register(User)
admin.site.register(Member)
