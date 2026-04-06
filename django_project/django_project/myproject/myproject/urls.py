from django.contrib import admin
from django.urls import path, include
from student import views as student_views

urlpatterns = [
    path('', student_views.home, name='home'),
    path('admin/', admin.site.urls),
    path('api/', include('student.urls')),
]