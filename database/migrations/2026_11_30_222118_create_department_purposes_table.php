<?php
// database/migrations/xxxx_xx_xx_xxxxxx_create_department_purposes_table.php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('department_purposes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('department_id')->constrained('departments', 'department_id')->onDelete('cascade');
            $table->string('purpose_name');
            $table->timestamps();
            
            // Ensure no duplicate purposes per department
            $table->unique(['department_id', 'purpose_name']);
        });
    }

    public function down()
    {
        Schema::dropIfExists('department_purposes');
    }
};