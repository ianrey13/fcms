<?php
namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DepartmentPurposesSeeder extends Seeder
{
    public function run(): void
    {
        $defaults = [
            'MTO' => [   // Municipal Treasury Office
                'Deposit Municipal Collections',
                'Withdraw or Process Municipal Funds',
                'Deliver or Retrieve Official Financial Documents',
                'Conduct Tax Collection Activities',
                'Attend Treasury-Related Meetings',
                'Coordinate with Financial Institutions',
                'Submit Financial Reports',
                'Attend Seminars and Trainings',
            ],
            'MO' => [    // Mayor's Office
                'Official Meeting',
                'Community Event',
                'Inspection of Projects',
                'Attend Ceremonial Activities',
                'Coordination with Other LGUs',
            ],
            'GSO' => [   // General Services Office
                'Vehicle Maintenance Check',
                'Deliver Office Supplies',
                'Inspect Facilities',
                'Attend Administrative Meetings',
                'Repair and Maintenance',
            ],
            'MDRRMO' => [
                'Emergency Response',
                'Disaster Preparedness Inspection',
                'Conduct Rescue Operations',
                'Attend DRRM Trainings',
                'Deliver Relief Goods',
            ],
            'ENGR' => [  // Municipal Engineering Office
                'Inspection of Infrastructure Projects',
                'Deliver Engineering Documents',
                'Attend Engineering Meetings',
                'Site Survey / Assessment',
                'Coordinate with Contractors',
            ],
            'SB' => [    // Sangguniang Bayan
                'Attend Session / Hearing',
                'Deliver Legislative Documents',
                'Attend Committee Meetings',
                'Coordinate with Barangay Officials',
                'Public Consultation',
            ],
            'MPDC' => [
                'Attend Planning Meetings',
                'Deliver Planning Documents',
                'Site Inspection / Monitoring',
                'Coordinate with NEDA / Regional Offices',
                'Conduct Socio-Economic Surveys',
            ],
            'MAO' => [   // Municipal Assessor's Office
                'Property Assessment',
                'Field Inspection of Properties',
                'Deliver Assessment Documents',
                'Attend Assessment Appeals',
                'Coordinate with Registry of Deeds',
            ],
            'RHU' => [   // Rural Health Unit
                'Medical Mission',
                'Deliver Medical Supplies',
                'Attend Health Trainings',
                'Immunization Activity',
                'Respond to Health Emergency',
            ],
            'AGRI' => [  // Municipal Agriculture Office
                'Distribute Agricultural Inputs',
                'Farm Inspection / Monitoring',
                'Attend Agriculture Trainings',
                'Deliver Seedlings / Fertilizers',
                'Coordinate with DA',
            ],
            'MENRO' => [
                'Environmental Inspection',
                'Waste Management Monitoring',
                'Attend Environmental Trainings',
                'Coastal / Forest Cleanup',
                'Coordinate with DENR',
            ],
            'PNP' => [
                'Police Visibility Patrol',
                'Attend Security Meetings',
                'Deliver Police Reports',
                'Coordinate with Barangay Peacekeepers',
                'Respond to Security Incident',
            ],
            'BFP' => [
                'Fire Safety Inspection',
                'Fire Drill / Training',
                'Respond to Fire Emergency',
                'Deliver Fire Reports',
                'Coordinate with Community Fire Brigades',
            ],
        ];

        foreach ($defaults as $deptCode => $purposes) {
            $dept = DB::table('departments')
                ->whereRaw('UPPER(TRIM(department_code)) = ?', [strtoupper(trim($deptCode))])
                ->first();

            if (!$dept) {
                $this->command->warn("⚠️  Department not found: {$deptCode} — skipping.");
                continue;
            }

            $inserted = 0;
            $updated  = 0;

            foreach ($purposes as $purpose) {
                $existing = DB::table('department_purposes')
                    ->where('department_id', $dept->department_id)
                    ->where('purpose_name', $purpose)
                    ->first();

                if ($existing) {
                    DB::table('department_purposes')
                        ->where('id', $existing->id)
                        ->update(['is_default' => true, 'updated_at' => now()]);
                    $updated++;
                } else {
                    DB::table('department_purposes')->insert([
                        'department_id' => $dept->department_id,
                        'purpose_name'  => $purpose,
                        'is_default'    => true,
                        'created_at'    => now(),
                        'updated_at'    => now(),
                    ]);
                    $inserted++;
                }
            }

            $this->command->info("✅ {$dept->department_code}: {$inserted} inserted, {$updated} updated");
        }
    }
}