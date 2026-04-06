from django.urls import path
from . import views

urlpatterns = [
    path('', views.home),
    path('login/', views.login_view, name='login_api'),
    path('signup/', views.signup_view, name='signup_api'),
    path('tenants/', views.tenants_list, name='tenants_api'),
    path('tenants/import/', views.import_tenants_from_excel, name='tenants_import_api'),
    path('complaints/raise/', views.raise_complaint, name='raise_complaint'),
    path('complaints/', views.get_complaints, name='get_complaints'),
    path('complaints/assign/', views.assign_complaint, name='assign_complaint'),
    path('complaints/update-status/', views.update_complaint_status, name='update_complaint_status'),
    path('members/', views.get_members, name='get_members'),
]