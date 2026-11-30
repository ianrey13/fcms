<?php
// app/Models/DepartmentPurpose.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DepartmentPurpose extends Model
{
    protected $table = 'department_purposes';
    protected $fillable = ['department_id', 'purpose_name'];
}