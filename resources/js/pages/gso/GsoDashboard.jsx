// src/pages/gso/GsoDashboard.jsx
import React, {
    useState,
    useEffect,
    useRef,
    useMemo,
    useCallback,
} from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { useOptimizedQuery } from "../../hooks/useOptimizedQuery";
import { useAutoRefresh } from "../../hooks/useAutoRefresh";
import { useRealtime } from "../../contexts/RealtimeContext";
import { gsoAPI, vehicleAPI, gpsAPI, departmentAPI } from "../../services/api";
import {
    MapContainer,
    TileLayer,
    Marker,
    Polyline,
    useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
    Car,
    CheckCircle,
    AlertTriangle,
    Wrench,
    RefreshCw,
    MapPin,
    Search,
    Activity,
    PlusCircle,
    Fuel,
    Clock,
    FileCheck,
    Loader2,
    Check,
    X,
    Truck,
    Eye,
    Play,
    Square,
    Sparkles,
    TrendingUp,
    Users,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "react-hot-toast";
import { cn } from "@/lib/utils";
import { OVERRIDE_REASONS, OVERRIDE_CUSTOM } from "../../utils/overrideReasons";


// ============================================
// HELPERS & MAP ICONS
// ============================================
const extractArray = (response) => {
    if (!response) return [];
    if (Array.isArray(response)) return response;
    if (Array.isArray(response.data)) return response.data;
    if (response.data && Array.isArray(response.data.data))
        return response.data.data;
    return [];
};

const formatDateShort = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};

const toNum = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
};

const getTicketNumber = (trip) =>
    trip?.ticket_number ||
    trip?.trip_ticket_number ||
    trip?.displayTicketNo ||
    trip?.tripTicketNumber ||
    trip?.tt_number ||
    "N/A";

const StatusPill = ({ status }) => {
    let label = "Pending";
    let color = "bg-orange-500/20 text-orange-400 border-orange-500/30";
    let Icon = Clock;

    if (status === "pending_mayors_office") {
        label = "Pending";
        color = "bg-orange-500/20 text-orange-400 border-orange-500/30";
        Icon = Clock;
    } else if (status === "funds_issued" || status === "acknowledged") {
        label = "Ready";
        color = "bg-blue-500/20 text-blue-400 border-blue-500/30";
        Icon = CheckCircle;
    } else if (status === "in_transit" || status === "paused") {
        label = status === "paused" ? "Paused" : "In Transit";
        color = "bg-purple-500/20 text-purple-400 border-purple-500/30";
        Icon = Truck;
    } else if (status === "completed" || status === "pending_gso_validation") {
        label = "Completed";
        color = "bg-emerald-500/20 text-emerald-400 border-emerald-500/30";
        Icon = CheckCircle;
    } else if (status === "closed") {
        label = "Closed";
        color = "bg-slate-600/50 text-slate-300 border-slate-500/50";
        Icon = CheckCircle;
    } else if (status === "cancelled") {
        label = "Cancelled";
        color = "bg-red-500/20 text-red-400 border-red-500/30";
        Icon = X;
    }

    return (
        <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide flex items-center gap-1.5 w-fit ${color}`}
        >
            <Icon className="h-3 w-3" /> {label}
        </span>
    );
};

const createSvgIcon = (color, iconPath) => {
    return L.divIcon({
        className: "custom-svg-icon",
        html: `<div style="
            background-color: ${color}; width: 28px; height: 28px; border-radius: 50%;
            border: 2px solid white; display: flex; align-items: center; justify-content: center;
            box-shadow: 0 4px 6px rgba(0,0,0,0.3);
        ">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                ${iconPath}
            </svg>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
    });
};

const icons = {
    start: createSvgIcon(
        "#22c55e",
        '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle>',
    ),
    end: createSvgIcon(
        "#ef4444",
        '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line>',
    ),
    vehicle: createSvgIcon(
        "#3b82f6",
        '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    ),
};

const MapBounds = ({ coords }) => {
    const map = useMap();
    useEffect(() => {
        if (coords && coords.length > 0) {
            map.fitBounds(coords, { padding: [50, 50], maxZoom: 16 });
        }
    }, [coords, map]);
    return null;
};

const ReplayMarker = ({ segments, replayIndex, icon }) => {
    const map = useMap();

    const getReplayPosition = () => {
        let count = 0;
        for (let seg of segments) {
            if (replayIndex < count + seg.coords.length) {
                return seg.coords[replayIndex - count];
            }
            count += seg.coords.length;
        }
        return null;
    };

    const position = getReplayPosition();

    useEffect(() => {
        if (position && position.length === 2) {
            map.panTo(position, { animate: true, duration: 0.5 });
        }
    }, [position, map]);

    return position ? <Marker position={position} icon={icon} /> : null;
};

const SEGMENT_COLORS = [
    "#3b82f6",
    "#8b5cf6",
    "#10b981",
    "#f59e0b",
    "#ef4444",
];

// ============================================
// PAGINATION COMPONENT
// ============================================
const Pagination = ({ currentPage, totalPages, onPageChange, totalItems, pageSize }) => {
    if (totalPages <= 1) return null;

    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = Math.min(currentPage * pageSize, totalItems);

    return (
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
            <p className="text-xs text-slate-400">
                Showing <span className="text-white font-medium">{startItem}</span> to{" "}
                <span className="text-white font-medium">{endItem}</span> of{" "}
                <span className="text-white font-medium">{totalItems}</span> entries
            </p>
            <div className="flex items-center gap-1">
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <Button
                        key={page}
                        size="sm"
                        variant="ghost"
                        onClick={() => onPageChange(page)}
                        className={cn(
                            "h-8 min-w-[32px] px-2 text-xs font-medium",
                            currentPage === page
                                ? "bg-blue-600 text-white hover:bg-blue-500"
                                : "text-slate-400 hover:text-white hover:bg-slate-800"
                        )}
                    >
                        {page}
                    </Button>
                ))}
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="h-8 w-8 p-0 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
};

// ============================================
// MAIN COMPONENT
// ============================================
const GsoDashboard = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [searchTerm, setSearchTerm] = useState("");
    const [deptFilter, setDeptFilter] = useState("all");

    const [selectedTicket, setSelectedTicket] = useState(null);
    const [showValidateDialog, setShowValidateDialog] = useState(false);
    const [hasWatchedReplay, setHasWatchedReplay] = useState(false);

   // ✅ OVERRIDE STATES
const [overrideTicket, setOverrideTicket] = useState(null);
const [showOverrideDialog, setShowOverrideDialog] = useState(false);
const [overrideData, setOverrideData] = useState({
    manual_distance_km: "",
    override_reason: "",       
    override_custom: "",      
});

    const [detailTicket, setDetailTicket] = useState(null);
    const [showDetailDialog, setShowDetailDialog] = useState(false);

    const [routeCoordinates, setRouteCoordinates] = useState([]);
    const [routeSegments, setRouteSegments] = useState([]);
    const [loadingRoute, setLoadingRoute] = useState(false);
    const [isReplaying, setIsReplaying] = useState(false);
    const [replayIndex, setReplayIndex] = useState(0);
    const [replaySpeed, setReplaySpeed] = useState(1);
    const replayIntervalRef = useRef(null);

    // ✅ PAGINATION STATES
    const PAGE_SIZE = 5;
    const [fuelBalancePage, setFuelBalancePage] = useState(1);
    const [validationPage, setValidationPage] = useState(1);
    const [ledgerPage, setLedgerPage] = useState(1);


    

    const fetchAllData = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: ["gso-dashboard-vehicles"] });
        queryClient.invalidateQueries({ queryKey: ["gso-dashboard-trips"] });
        queryClient.invalidateQueries({ queryKey: ["gps-active-trips"] });
        queryClient.invalidateQueries({ queryKey: ["gso-pending-validation"] });
    }, [queryClient]);

    useAutoRefresh(
        ["gso-trip-updated", "gps-active-trips", "trip-completed", "trip-created"],
        fetchAllData,
    );

    // ============ QUERIES ============
    const { data: vehiclesRaw = [], isLoading: vehiclesLoading } =
        useOptimizedQuery({
            queryKey: ["gso-dashboard-vehicles"],
            queryFn: async () => extractArray(await vehicleAPI.getAll()),
        });
    const vehicles = useMemo(
        () => (Array.isArray(vehiclesRaw) ? vehiclesRaw : []),
        [vehiclesRaw],
    );

    const { data: departmentsRaw = [] } = useOptimizedQuery({
        queryKey: ["gso-dashboard-departments"],
        queryFn: async () => extractArray(await departmentAPI.getAll()),
    });
    const departments = useMemo(
        () => (Array.isArray(departmentsRaw) ? departmentsRaw : []),
        [departmentsRaw],
    );

    const { data: activeTripsRaw = [], isLoading: activeTripsLoading } =
        useQuery({
            queryKey: ["gps-active-trips"],
            queryFn: async () => {
                try {
                    const res = await gpsAPI.getActiveTrips();
                    return Array.isArray(res.data?.data) ? res.data.data : [];
                } catch {
                    return [];
                }
            },
            refetchInterval: 15000,
        });
    const activeTrips = useMemo(
        () => (Array.isArray(activeTripsRaw) ? activeTripsRaw : []),
        [activeTripsRaw],
    );

    const { data: allTripsRaw = [], isLoading: tripsLoading } =
        useOptimizedQuery({
            queryKey: ["gso-dashboard-trips"],
            queryFn: async () => {
                const trips = extractArray(await gsoAPI.getAllTrips());
                return trips.filter((trip) => {
                    const status = (trip.status || "").toLowerCase();
                    if (["cancelled", "rejected", "returned_for_revision"].includes(status)) {
                        return false;
                    }
                    return true;
                });
            },
        });

    const allTrips = useMemo(
        () => (Array.isArray(allTripsRaw) ? allTripsRaw : []),
        [allTripsRaw],
    );

    const { data: pendingValidationRaw = [], isLoading: validationLoading } =
        useOptimizedQuery({
            queryKey: ["gso-pending-validation"],
            queryFn: async () => {
                const trips = extractArray(await gsoAPI.getPendingValidation());
                return trips;
            },
        });

    const pendingValidation = useMemo(
        () => Array.isArray(pendingValidationRaw) ? pendingValidationRaw : [],
        [pendingValidationRaw],
    );

    // ============ MUTATIONS ============
    const validateMutation = useMutation({
        mutationFn: async ({ ticketId }) => {
            if (!ticketId) throw new Error("Ticket ID is missing");
            const response = await gsoAPI.validateTrip(ticketId, {});
            return response.data;
        },
        onSuccess: (data) => {
            toast.success(data.message || "Trip validated successfully!");
            queryClient.invalidateQueries({ queryKey: ["gso-pending-validation"] });
            queryClient.invalidateQueries({ queryKey: ["gso-dashboard-trips"] });
            setShowValidateDialog(false);
            setSelectedTicket(null);
            setHasWatchedReplay(false);
        },
        onError: (error) => {
            toast.error(
                error?.response?.data?.message ||
                    error.message ||
                    "Failed to validate trip",
            );
        },
    });

    // ✅ OVERRIDE MUTATION
    const forceCompleteMutation = useMutation({
        mutationFn: async ({ ticketId, data }) => {
            const response = await gsoAPI.forceCompleteTrip(ticketId, data);
            return response.data;
        },
        onSuccess: (data) => {
            toast.success(data.message || "Trip manually completed successfully.");
            queryClient.invalidateQueries({ queryKey: ["gso-pending-validation"] });
            queryClient.invalidateQueries({ queryKey: ["gso-dashboard-trips"] });
            queryClient.invalidateQueries({ queryKey: ["gps-active-trips"] });
            queryClient.invalidateQueries({ queryKey: ["gso-dashboard-vehicles"] });
            setShowOverrideDialog(false);
            setOverrideTicket(null);
           setOverrideData({ manual_distance_km: "", override_reason: "", override_custom: "" });
        },
        onError: (error) => {
            toast.error(error?.response?.data?.message || "Failed to force complete trip");
        },
    });

    // ============ DERIVED DATA ============
    const totalVehicles = vehicles.length;
    const serviceable = vehicles.filter(
        (v) => v.status === "active" && !v.maintenance_flag,
    ).length;
    const unserviceable = vehicles.filter((v) => v.status !== "active").length;
    const maintenance = vehicles.filter((v) => v.maintenance_flag).length;

    const inUse = activeTrips.length;
    const available = totalVehicles - inUse;
    const utilizationPct =
        totalVehicles > 0 ? Math.round((inUse / totalVehicles) * 100) : 0;

    const inTransitTrips = useMemo(
        () => activeTrips.filter((t) => t.status === "in_transit" || t.status === "paused"),
        [activeTrips],
    );

    const recentTrips = useMemo(() => {
        return [...allTrips]
            .sort((a, b) => {
                const dateA = new Date(a.created_at || a.trip_date || a.submitted_at || 0).getTime();
                const dateB = new Date(b.created_at || b.trip_date || b.submitted_at || 0).getTime();
                return dateB - dateA;
            })
            .slice(0, 5);
    }, [allTrips]);

    const filteredVehicles = useMemo(() => {
        let result = vehicles;
        if (deptFilter !== "all") {
            result = result.filter(
                (v) => v.department_id?.toString() === deptFilter,
            );
        }
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(
                (v) =>
                    v.plate_number?.toLowerCase().includes(lower) ||
                    v.vehicle_model?.toLowerCase().includes(lower) ||
                    v.department?.department_name
                        ?.toLowerCase()
                        .includes(lower),
            );
        }
        return result;
    }, [vehicles, searchTerm, deptFilter]);

    // ✅ PAGINATED VEHICLES (Fuel Balance)
    const totalFuelBalancePages = Math.ceil(filteredVehicles.length / PAGE_SIZE);
    const paginatedVehicles = useMemo(() => {
        const start = (fuelBalancePage - 1) * PAGE_SIZE;
        return filteredVehicles.slice(start, start + PAGE_SIZE);
    }, [filteredVehicles, fuelBalancePage]);

    // Reset fuel balance page when search/filter changes
    useEffect(() => {
        setFuelBalancePage(1);
    }, [searchTerm, deptFilter]);

    // ✅ PAGINATED PENDING VALIDATION
    const totalValidationPages = Math.ceil(pendingValidation.length / PAGE_SIZE);
    const paginatedValidation = useMemo(() => {
        const start = (validationPage - 1) * PAGE_SIZE;
        return pendingValidation.slice(start, start + PAGE_SIZE);
    }, [pendingValidation, validationPage]);

  

    const vehicleLedgerBalances = useMemo(() => {
        const balances = {};

        vehicles.forEach(v => {
            const vehicleTrips = allTrips
                .filter(t =>
                    t.vehicle?.plate_number === v.plate_number &&
                    !['cancelled', 'rejected', 'returned_for_revision', 'pending_mayors_office'].includes(t.status)
                )
                .map(trip => {
                    const rawFuelIn =
                        trip.gasSlip?.fuelReceipt?.liters_availed ??
                        trip.gas_slip?.fuel_receipt?.liters_availed ??
                        trip.liters_availed;

                    const hasFuelInput = rawFuelIn !== undefined && rawFuelIn !== null && rawFuelIn !== "";
                    const fuelIn = hasFuelInput ? toNum(rawFuelIn) : null;

                    const isCompleted = ['completed', 'pending_gso_validation', 'closed'].includes(trip.status);
                    const distance = isCompleted ? toNum(trip.actual_distance_km || trip.gps_distance_km) : 0;

                    let efficiency = toNum(v.reference_efficiency) || 10;
                    if (efficiency < 6 || efficiency > 20) efficiency = 10;

                    const fuelOut = distance > 0 ? (distance / efficiency) : 0;

                    return {
                        fuelIn,
                        fuelOut,
                        sortTime: new Date(trip.created_at || trip.submitted_at || trip.trip_date || 0).getTime(),
                    };
                });

            if (vehicleTrips.length === 0) {
                balances[v.vehicle_id] = toNum(v.current_fuel_balance);
                return;
            }

            vehicleTrips.sort((a, b) => a.sortTime - b.sortTime);

            const initialRaw = v.initial_estimated_fuel;
            const hasInitial = initialRaw !== undefined && initialRaw !== null && initialRaw !== '';

            let prev = hasInitial
                ? toNum(initialRaw)
                : toNum(v.current_fuel_balance) - vehicleTrips.reduce((s, r) => s + (r.fuelIn ?? 0), 0) + vehicleTrips.reduce((s, r) => s + r.fuelOut, 0);

            vehicleTrips.forEach(r => {
                prev = prev + (r.fuelIn ?? 0) - r.fuelOut;
            });

            balances[v.vehicle_id] = Math.max(0, prev);
        });

        return balances;
    }, [vehicles, allTrips]);

    // ✅ ENHANCED INSIGHTS (message + why + recommendation)
    const textInsights = useMemo(() => {
        if (allTrips.length === 0 && vehicles.length === 0) return null;

        // ============================================
        // 1. FUEL BALANCE
        // ============================================
        let critical = 0;
        let low = 0;
        let sufficient = 0;

        vehicles.forEach((v) => {
            const currentFuel =
                vehicleLedgerBalances[v.vehicle_id] !== undefined
                    ? vehicleLedgerBalances[v.vehicle_id]
                    : toNum(v.current_fuel_balance);

            const tankCap = toNum(v.tank_capacity) || 60;
            if (tankCap <= 0) return;

            const pct = (currentFuel / tankCap) * 100;
            if (pct <= 20) critical++;
            else if (pct <= 50) low++;
            else sufficient++;
        });

        const totalWithFuel = critical + low + sufficient;

        let fuelBalanceMsg = "";
        let fuelBalanceWhy = "";
        let fuelBalanceRec = "";

        if (totalWithFuel === 0) {
            fuelBalanceMsg = "No vehicles with fuel data recorded yet.";
            fuelBalanceWhy = "Fuel balance is derived from the ledger (fuel in minus fuel out). No trips with fuel data have been recorded.";
            fuelBalanceRec = "Record fuel availed on gas slips so balances can be computed.";
        } else if (critical > 0) {
            fuelBalanceMsg = `⚠️ ${critical} ${critical === 1 ? "vehicle is" : "vehicles are"} at CRITICAL fuel level (≤20%). ${low} low, ${sufficient} sufficient.`;
            fuelBalanceWhy = "Critical fuel means the computed ledger balance is ≤20% of tank capacity. This usually happens after long trips without a recorded refuel.";
            fuelBalanceRec = "Refuel or reassign critical vehicles before dispatching them on new trips.";
        } else if (low > 0) {
            fuelBalanceMsg = `${low} ${low === 1 ? "vehicle is" : "vehicles are"} at LOW fuel (21–50%). ${sufficient} sufficient, 0 critical.`;
            fuelBalanceWhy = "Low fuel means the ledger balance is between 21% and 50% of tank capacity.";
            fuelBalanceRec = "Schedule refueling for low-fuel vehicles to avoid mid-trip shortages.";
        } else {
            fuelBalanceMsg = `All ${sufficient} ${sufficient === 1 ? "vehicle has" : "vehicles have"} SUFFICIENT fuel (>50%).`;
            fuelBalanceWhy = "Every vehicle with fuel data is above 50% of tank capacity.";
            fuelBalanceRec = "No action needed. Continue recording fuel in/out per trip.";
        }

        // ============================================
        // 2. VEHICLE AVAILABILITY
        // ============================================
        const serviceableVehicles = vehicles.filter(
            (v) => v.status === "active" && !v.maintenance_flag
        );

        const busyVehicleIds = new Set(
            activeTrips.map((t) => t.vehicle_id).filter(Boolean)
        );

        pendingValidation.forEach((t) => {
            if (t.vehicle_id) busyVehicleIds.add(t.vehicle_id);
        });

        const assignedCount = serviceableVehicles.filter((v) =>
            busyVehicleIds.has(v.vehicle_id)
        ).length;
        const availableCount = serviceableVehicles.length - assignedCount;

        let vehicleAvailMsg = "";
        let vehicleAvailWhy = "";
        let vehicleAvailRec = "";

        if (serviceableVehicles.length === 0) {
            vehicleAvailMsg = "No serviceable vehicles found.";
            vehicleAvailWhy = "A vehicle is serviceable when status is active and maintenance_flag is false.";
            vehicleAvailRec = "Mark repaired vehicles active and clear maintenance flags.";
        } else if (availableCount === 0) {
            vehicleAvailMsg = `⚠️ All ${serviceableVehicles.length} serviceable vehicles are currently assigned. No vehicles free for new trips.`;
            vehicleAvailWhy = "Every serviceable vehicle is linked to an active trip or a trip awaiting validation.";
            vehicleAvailRec = "Validate pending trips or complete in-transit trips to free vehicles.";
        } else {
            vehicleAvailMsg = `${availableCount} of ${serviceableVehicles.length} serviceable ${availableCount === 1 ? "vehicle is" : "vehicles are"} available for new trips. ${assignedCount} currently assigned.`;
            vehicleAvailWhy = "Available = serviceable vehicles not linked to an active or pending-validation trip.";
            vehicleAvailRec = "Assign available vehicles to new trip requests.";
        }

        // ============================================
        // 3. DRIVER INSIGHT
        // ============================================
        const driverCounts = {};
        allTrips.forEach((t) => {
            const driverName = t.driver_name || t.driver?.user?.full_name;
            if (driverName) {
                driverCounts[driverName] = (driverCounts[driverName] || 0) + 1;
            }
        });
        let topDriver = "N/A";
        let maxDriverTrips = 0;
        Object.entries(driverCounts).forEach(([name, count]) => {
            if (count > maxDriverTrips) {
                maxDriverTrips = count;
                topDriver = name;
            }
        });

        // ============================================
        // 4. NEW: TRIP COMPLETION (mirrors "Appointments")
        // ============================================
        const totalTrips = allTrips.length;
        const completedTrips = allTrips.filter((t) =>
            ["completed", "pending_gso_validation", "closed"].includes((t.status || "").toLowerCase())
        ).length;
        const inTransitCount = allTrips.filter((t) =>
            ["in_transit", "paused"].includes((t.status || "").toLowerCase())
        ).length;
        const pendingTrips = allTrips.filter((t) =>
            ["pending_mayors_office", "funds_issued", "acknowledged"].includes((t.status || "").toLowerCase())
        ).length;
        const completedPct = totalTrips > 0 ? Math.round((completedTrips / totalTrips) * 100) : 0;

        let tripMsg = "";
        let tripWhy = "";
        let tripRec = "";

        if (totalTrips === 0) {
            tripMsg = "No trips on record yet.";
            tripWhy = "Trips appear here once created by GSO or requested by departments.";
            tripRec = "Create a trip to start tracking completion.";
        } else {
            tripMsg = `There are ${totalTrips} trips on record: ${completedTrips} completed (${completedPct}%), ${inTransitCount} in transit, ${pendingTrips} pending.`;
            tripWhy = "Most trips are being completed, so the fleet is converting requests into actual runs. Pending trips are waiting for approval or funds issuance.";
            tripRec = pendingTrips > 0
                ? `Review and approve the ${pendingTrips} pending ${pendingTrips === 1 ? "trip" : "trips"} so vehicles can be dispatched.`
                : "No pending trips. Keep validating completed trips promptly.";
        }

        // ============================================
        // 5. NEW: VALIDATION BACKLOG (mirrors "Revenue")
        // ============================================
        const pendingValCount = pendingValidation.length;
        let valMsg = "";
        let valWhy = "";
        let valRec = "";

        if (pendingValCount === 0) {
            valMsg = "No trips awaiting validation.";
            valWhy = "Validation backlog is empty — every completed trip has been reviewed.";
            valRec = "No action needed.";
        } else {
            valMsg = `${pendingValCount} ${pendingValCount === 1 ? "trip is" : "trips are"} awaiting GSO validation.`;
            valWhy = "Trips only count toward the ledger and free up vehicles once validated. Unvalidated trips keep vehicles flagged as assigned and delay fuel ledger updates.";
            valRec = "Open Pending Validation and validate trips (replay route + confirm distance) to release vehicles and finalize fuel balances.";
        }

        return {
            fuelBalance: {
                critical,
                low,
                sufficient,
                total: totalWithFuel,
                message: fuelBalanceMsg,
                why: fuelBalanceWhy,
                recommendation: fuelBalanceRec,
            },
            vehicleAvailability: {
                serviceableTotal: serviceableVehicles.length,
                assigned: assignedCount,
                available: availableCount,
                message: vehicleAvailMsg,
                why: vehicleAvailWhy,
                recommendation: vehicleAvailRec,
            },
            drivers: {
                topDriver,
                maxDriverTrips,
            },
            tripCompletion: {
                total: totalTrips,
                completed: completedTrips,
                inTransit: inTransitCount,
                pending: pendingTrips,
                completedPct,
                message: tripMsg,
                why: tripWhy,
                recommendation: tripRec,
            },
            validationBacklog: {
                count: pendingValCount,
                message: valMsg,
                why: valWhy,
                recommendation: valRec,
            },
        };
    }, [allTrips, vehicles, activeTrips, pendingValidation, vehicleLedgerBalances]);

    const ledgerRows = useMemo(() => {
        const r2 = (n) => parseFloat(toNum(n).toFixed(2));

        const ledgerTrips = allTrips.filter(trip => {
            const status = (trip.status || "").toLowerCase();
            if (["cancelled", "rejected", "returned_for_revision", "pending_mayors_office"].includes(status)) {
                return false;
            }
            return true;
        });

        const rows = ledgerTrips.map((trip) => {
            const vehicle =
                vehicles.find((v) => v.vehicle_id === trip.vehicle_id) ||
                vehicles.find(
                    (v) => v.plate_number === trip.vehicle?.plate_number,
                ) ||
                trip.vehicle;

            const rawFuelIn =
                trip.gasSlip?.fuelReceipt?.liters_availed ??
                trip.gas_slip?.fuel_receipt?.liters_availed ??
                trip.liters_availed;

            const hasFuelInput = rawFuelIn !== undefined && rawFuelIn !== null && rawFuelIn !== "";
            const fuelIn = hasFuelInput ? toNum(rawFuelIn) : null;

            const status = (trip.status || "").toLowerCase();
            const isCompleted = [
                "completed",
                "pending_gso_validation",
                "closed",
            ].includes(status);

            const distance = isCompleted
                ? toNum(trip.actual_distance_km || trip.gps_distance_km)
                : 0;

            let efficiency = toNum(vehicle?.reference_efficiency) || 10;
            if (efficiency < 6 || efficiency > 20) {
                efficiency = 10;
            }

            const rawFuelOut = distance > 0 ? distance / efficiency : 0;

            return {
                trip,
                vehicle,
                vehicleKey:
                    trip.vehicle_id ??
                    trip.vehicle?.vehicle_id ??
                    trip.vehicle?.plate_number ??
                    "unknown",
                fuelIn: fuelIn !== null ? r2(fuelIn) : null,
                fuelOut: r2(rawFuelOut),
                distance,
                efficiency,
                sortTime: new Date(
                    trip.created_at ||
                        trip.submitted_at ||
                        trip.trip_date ||
                        0,
                ).getTime(),
            };
        });

        const groups = {};
        rows.forEach((r) => {
            (groups[r.vehicleKey] = groups[r.vehicleKey] || []).push(r);
        });

        Object.values(groups).forEach((list) => {
            list.sort((a, b) => a.sortTime - b.sortTime);

            const first = list[0];
            const totalIn = list.reduce((s, r) => s + (r.fuelIn ?? 0), 0);
            const totalOut = list.reduce((s, r) => s + r.fuelOut, 0);

            const initialRaw = first.vehicle?.initial_estimated_fuel;
            const hasInitial =
                initialRaw !== undefined &&
                initialRaw !== null &&
                initialRaw !== "";

            let anchor;
            if (hasInitial) {
                anchor = toNum(initialRaw);
            } else {
                anchor =
                    toNum(first.vehicle?.current_fuel_balance) -
                    totalIn +
                    totalOut;
            }

            let prev = r2(anchor);
            list.forEach((r) => {
                r.beginning = prev;
                r.balance = r2(r.beginning + (r.fuelIn ?? 0) - r.fuelOut);
                prev = r.balance;
            });
        });

        return [...rows]
            .sort((a, b) => b.sortTime - a.sortTime)
            .map((r) => ({
                ...r.trip,
                driver_name:
                    r.trip.driver_name ||
                    r.trip.driver?.user?.full_name ||
                    r.trip.driver?.full_name ||
                    r.trip.driver?.name ||
                    "N/A",
                beginning: r.beginning.toFixed(2),
                fuelIn: r.fuelIn !== null ? r.fuelIn.toFixed(2) : null,
                fuelOut: r.fuelOut.toFixed(2),
                distanceKm: r.distance,
                efficiencyUsed: r.efficiency,
                balance: r.balance.toFixed(2),
                vehicleString: r.trip.vehicle
                    ? `${r.trip.vehicle.vehicle_model} - ${r.trip.vehicle.plate_number}`
                    : "N/A",
                displayTicketNo: getTicketNumber(r.trip),
                displayId: r.trip.id || r.trip.trip_ticket_id,
                displayDate: r.trip.trip_date || r.trip.submitted_at,
            }));
    }, [allTrips, vehicles]);

    // ✅ PAGINATED LEDGER
    const totalLedgerPages = Math.ceil(ledgerRows.length / PAGE_SIZE);
    const paginatedLedger = useMemo(() => {
        const start = (ledgerPage - 1) * PAGE_SIZE;
        return ledgerRows.slice(start, start + PAGE_SIZE);
    }, [ledgerRows, ledgerPage]);

    // ============================================
    // SHARED: load route + segments
    // ============================================
    const loadRoute = useCallback(async (trip) => {
        setRouteCoordinates([]);
        setRouteSegments([]);
        setLoadingRoute(true);
        setReplayIndex(0);

        try {
            const tripId = trip.displayId || trip.id || trip.trip_ticket_id || trip.trip_id;
            if (!tripId) throw new Error("Invalid Trip ID");

            const res = await gpsAPI.getTripRoute(tripId);
            const data = res?.data?.data || {};

            const rawSegments = Array.isArray(data.segments) ? data.segments : [];
            const segments = rawSegments
                .map((seg) => ({
                    historyId: seg.history_id,
                    tripNumber: seg.trip_number,
                    status: seg.status,
                    startedAt: seg.started_at,
                    endedAt: seg.ended_at,
                    distanceKm: toNum(seg.distance_km),
                    pingCount: seg.ping_count ?? 0,
                    coords: (seg.track || [])
                        .map((p) => [
                            parseFloat(p.latitude),
                            parseFloat(p.longitude),
                        ])
                        .filter((c) => !isNaN(c[0]) && !isNaN(c[1])),
                }))
                .filter((seg) => seg.coords.length > 0);

            const flatCoords = segments.flatMap((s) => s.coords);
            const fallback = (data.track || [])
                .map((p) => [parseFloat(p.latitude), parseFloat(p.longitude)])
                .filter((c) => !isNaN(c[0]) && !isNaN(c[1]));

            const coords = flatCoords.length > 0 ? flatCoords : fallback;

            setRouteSegments(segments);
            setRouteCoordinates(coords);

            return { segments, coords };
        } catch (e) {
            console.error("Failed to load route", e);
            toast.error("Could not load route data.");
            return { segments: [], coords: [] };
        } finally {
            setLoadingRoute(false);
        }
    }, []);

    const startReplay = useCallback((segmentsData, currentSpeed = 1) => {
        if (replayIntervalRef.current) {
            clearInterval(replayIntervalRef.current);
            replayIntervalRef.current = null;
        }
        setIsReplaying(true);
        setReplayIndex(0);

        const flatWithBreaks = [];
        segmentsData.forEach((seg, i) => {
            if (i > 0) flatWithBreaks.push(null);
            flatWithBreaks.push(...seg.coords);
        });

        let currentIdx = 0;
        const intervalTime = 200 / currentSpeed;

        replayIntervalRef.current = setInterval(() => {
            currentIdx++;
            if (currentIdx >= flatWithBreaks.length) {
                clearInterval(replayIntervalRef.current);
                replayIntervalRef.current = null;
                setIsReplaying(false);
                setReplayIndex(flatWithBreaks.length - 1);
                setHasWatchedReplay(true);
                return;
            }

            if (flatWithBreaks[currentIdx] === null) {
                return;
            }
            setReplayIndex(currentIdx);
        }, intervalTime);
    }, []);

    const handleStopReplay = useCallback(() => {
        setIsReplaying(false);
        setReplayIndex(0);
        if (replayIntervalRef.current) {
            clearInterval(replayIntervalRef.current);
            replayIntervalRef.current = null;
        }
    }, []);

    const handleChangeSpeed = (speed) => {
        setReplaySpeed(speed);
        if (isReplaying) {
            startReplay(routeSegments.length > 0 ? routeSegments : [{ coords: routeCoordinates }], speed);
        }
    };

    // ============================================
    // HANDLERS
    // ============================================
    const handleOpenValidateDialog = useCallback(
        async (trip) => {
            setSelectedTicket(trip);
            setShowValidateDialog(true);
            setHasWatchedReplay(false);

            const { segments, coords } = await loadRoute(trip);

            if (coords.length >= 2) {
                const replayData = segments.length > 0
                    ? segments
                    : [{ coords }];
                setTimeout(() => startReplay(replayData, replaySpeed), 500);
            } else {
                setHasWatchedReplay(true);
                toast.error("No route points available for replay.");
            }
        },
        [loadRoute, startReplay, replaySpeed],
    );

    const handleOpenDetailDialog = useCallback(
        async (trip) => {
            setDetailTicket(trip);
            setShowDetailDialog(true);

            const { segments, coords } = await loadRoute(trip);

            if (coords.length >= 2) {
                const replayData = segments.length > 0
                    ? segments
                    : [{ coords }];
                setTimeout(() => startReplay(replayData, replaySpeed), 500);
            } else {
                toast.error("No route points available for replay.");
            }
        },
        [loadRoute, startReplay, replaySpeed],
    );

    const handleOpenOverrideDialog = (trip) => {
    setOverrideTicket(trip);
    setOverrideData({
        manual_distance_km: trip.actual_distance_km || trip.distanceKm || trip.actual_distance || "",
        override_reason: "",
        override_custom: "",
    });
    setShowOverrideDialog(true);
};

   const handleConfirmOverride = () => {
    const isCustom = overrideData.override_reason === OVERRIDE_CUSTOM;

    const finalReason = isCustom
        ? overrideData.override_custom.trim()
        : overrideData.override_reason.trim();

    if (!finalReason) {
        return toast.error(
            isCustom
                ? "Please specify the reason for the manual override."
                : "Please select a reason for the manual override."
        );
    }

    const ticketId =
        overrideTicket?.displayId ||
        overrideTicket?.id ||
        overrideTicket?.trip_ticket_id ||
        overrideTicket?.trip_id;

    forceCompleteMutation.mutate({
        ticketId,
        data: {
            manual_distance_km: parseFloat(overrideData.manual_distance_km) || 0,
            override_reason: isCustom ? `Others: ${finalReason}` : finalReason,
        },
    });
};
    useEffect(() => {
        return () => {
            if (replayIntervalRef.current)
                clearInterval(replayIntervalRef.current);
        };
    }, []);

    useEffect(() => {
        if (!showValidateDialog) {
            handleStopReplay();
        }
    }, [showValidateDialog, handleStopReplay]);

    useEffect(() => {
        if (!showDetailDialog) {
            handleStopReplay();
            setRouteCoordinates([]);
            setRouteSegments([]);
        }
    }, [showDetailDialog, handleStopReplay]);

    // ============================================
    // RENDER HELPERS
    // ============================================
    const renderSegments = () => {
        if (routeSegments.length > 0) {
            return routeSegments.map((seg, i) => {
                const color = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
                return (
                    <Polyline
                        key={`seg-${seg.historyId ?? i}`}
                        positions={seg.coords}
                        color={color}
                        weight={4}
                        dashArray={
                            seg.status === "in_progress" ? "6 6" : undefined
                        }
                    />
                );
            });
        }
        if (routeCoordinates.length > 0) {
            return (
                <Polyline
                    positions={routeCoordinates}
                    color="#3b82f6"
                    weight={4}
                />
            );
        }
        return null;
    };

    const renderSegmentBadges = () => {
        if (routeSegments.length <= 1) return null;
        return (
            <div className="flex flex-wrap gap-2">
                {routeSegments.map((seg, i) => {
                    const color = SEGMENT_COLORS[i % SEGMENT_COLORS.length];
                    return (
                        <span
                            key={`badge-${seg.historyId ?? i}`}
                            className="text-[10px] font-bold px-2 py-1 rounded-full border"
                            style={{
                                color,
                                borderColor: color,
                                backgroundColor: color + "20",
                            }}
                        >
                            Trip {seg.tripNumber} — {seg.distanceKm.toFixed(2)} km
                            {seg.status === "in_progress" && " • in progress"}
                        </span>
                    );
                })}
            </div>
        );
    };

    const renderReplayControls = () => (
        <div className="flex items-center gap-2 bg-[#121829] p-1 rounded-lg border border-slate-700 shadow-lg">
            {[0.5, 1, 2, 4].map((speed) => (
                <button
                    key={speed}
                    onClick={() => handleChangeSpeed(speed)}
                    className={cn(
                        "px-2 py-1 text-[10px] font-bold rounded transition-colors",
                        replaySpeed === speed
                            ? "bg-blue-600 text-white"
                            : "text-slate-400 hover:text-white hover:bg-slate-700"
                    )}
                >
                    {speed}x
                </button>
            ))}
        </div>
    );

    return (
        <div className="min-h-screen bg-[#090e1a] p-4 md:p-6 font-sans text-slate-200">
            <div className="max-w-[1600px] mx-auto space-y-6">
                {/* 1. HERO HEADER */}
                <div className="relative overflow-hidden bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#0f172a] rounded-2xl p-6 md:p-8 border border-blue-900/50 shadow-2xl">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <Badge className="bg-emerald-500/20 text-emerald-400 border-none rounded-full px-3 py-1 text-[10px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 mr-1.5 animate-pulse" />{" "}
                                    GSO Office
                                </Badge>
                                <Badge className="bg-blue-600 text-white border-none rounded-full px-3 py-1 text-[10px]">
                                    General Services Office
                                </Badge>
                                <Badge className="bg-purple-600 text-white border-none rounded-full px-3 py-1 text-[10px]">
                                    MIS Dashboard
                                </Badge>
                            </div>
                            <h1 className="text-3xl font-bold text-white tracking-tight">
                                GSO Dashboard
                            </h1>
                            <p className="text-blue-200/70 text-sm mt-1 max-w-lg">
                                Monitor vehicle status, fuel balance, and trip activities in MIS or Laguindingan.
                            </p>
                        </div>
                        <div className="flex gap-3">
                            <Button
                                onClick={fetchAllData}
                                variant="outline"
                                className="bg-white/10 border-white/20 text-white hover:bg-white/20 rounded-xl h-10 px-4"
                            >
                                <RefreshCw className={cn("h-4 w-4 mr-2", (vehiclesLoading || activeTripsLoading) && "animate-spin")} />
                                Refresh
                            </Button>
                            <Button
                                onClick={() => navigate("/gso/create-trip")}
                                className="bg-blue-600 hover:bg-blue-500 text-white rounded-xl h-10 px-6 shadow-lg shadow-blue-500/20"
                            >
                                <PlusCircle className="h-4 w-4 mr-2" /> Create Trip
                            </Button>
                        </div>
                    </div>
                </div>

                {/* 2. STATS CARDS */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card className="bg-[#121829] border-slate-800 shadow-lg">
                        <CardContent className="p-5 flex items-center justify-between">
                            <div>
                                <p className="text-3xl font-bold text-white">{totalVehicles}</p>
                                <p className="text-sm font-medium text-slate-300 mt-1">Total Vehicles</p>
                            </div>
                            <div className="p-3 bg-blue-600/20 rounded-xl"><Car className="h-6 w-6 text-blue-500" /></div>
                        </CardContent>
                    </Card>
                    <Card className="bg-[#121829] border-slate-800 shadow-lg">
                        <CardContent className="p-5 flex items-center justify-between">
                            <div>
                                <p className="text-3xl font-bold text-white">{serviceable}</p>
                                <p className="text-sm font-medium text-slate-300 mt-1">Serviceable</p>
                            </div>
                            <div className="p-3 bg-emerald-600/20 rounded-xl"><CheckCircle className="h-6 w-6 text-emerald-500" /></div>
                        </CardContent>
                    </Card>
                    <Card className="bg-[#121829] border-slate-800 shadow-lg">
                        <CardContent className="p-5 flex items-center justify-between">
                            <div>
                                <p className="text-3xl font-bold text-white">{unserviceable}</p>
                                <p className="text-sm font-medium text-slate-300 mt-1">Unserviceable</p>
                            </div>
                            <div className="p-3 bg-red-600/20 rounded-xl"><AlertTriangle className="h-6 w-6 text-red-500" /></div>
                        </CardContent>
                    </Card>
                    <Card className="bg-[#121829] border-slate-800 shadow-lg">
                        <CardContent className="p-5 flex items-center justify-between">
                            <div>
                                <p className="text-3xl font-bold text-white">{maintenance}</p>
                                <p className="text-sm font-medium text-slate-300 mt-1">Under Maintenance</p>
                            </div>
                            <div className="p-3 bg-amber-600/20 rounded-xl"><Wrench className="h-6 w-6 text-amber-500" /></div>
                        </CardContent>
                    </Card>
                </div>

                {/* ✅ SMART INSIGHTS SECTION (message + why + recommendation) */}
                {textInsights && (
                    <Card className="bg-gradient-to-br from-[#121829] to-[#0b101c] border-slate-800 shadow-lg rounded-2xl overflow-hidden">
                        <CardHeader className="border-b border-slate-800/50 pb-4 bg-slate-800/10">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-purple-500/10 rounded-lg">
                                    <Sparkles className="h-5 w-5 text-purple-400" />
                                </div>
                                <div>
                                    <CardTitle className="text-white text-lg">Insights</CardTitle>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-6 space-y-6">

                            {/* ✅ FUEL BALANCE */}
                            <div className="space-y-2">
                                <h4 className="text-[10px] font-bold text-orange-400 uppercase tracking-wider">Fuel Balance</h4>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    {textInsights.fuelBalance.message}
                                </p>
                                {textInsights.fuelBalance.why && (
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        <span className="text-slate-500 font-semibold">Why: </span>
                                        {textInsights.fuelBalance.why}
                                    </p>
                                )}
                                {textInsights.fuelBalance.recommendation && (
                                    <p className="text-xs text-emerald-300/80 leading-relaxed">
                                        <span className="text-emerald-400 font-semibold">Recommendation: </span>
                                        {textInsights.fuelBalance.recommendation}
                                    </p>
                                )}
                            </div>

                            {/* ✅ VEHICLE AVAILABILITY */}
                            <div className="space-y-2">
                                <h4 className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">Vehicle Availability</h4>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    {textInsights.vehicleAvailability.message}
                                </p>
                                {textInsights.vehicleAvailability.why && (
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        <span className="text-slate-500 font-semibold">Why: </span>
                                        {textInsights.vehicleAvailability.why}
                                    </p>
                                )}
                                {textInsights.vehicleAvailability.recommendation && (
                                    <p className="text-xs text-emerald-300/80 leading-relaxed">
                                        <span className="text-emerald-400 font-semibold">Recommendation: </span>
                                        {textInsights.vehicleAvailability.recommendation}
                                    </p>
                                )}
                            </div>

                            {/* ✅ TRIP COMPLETION */}
                            <div className="space-y-2">
                                <h4 className="text-[10px] font-bold text-purple-400 uppercase tracking-wider">Trip Completion</h4>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    {textInsights.tripCompletion.message}
                                </p>
                                {textInsights.tripCompletion.why && (
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        <span className="text-slate-500 font-semibold">Why: </span>
                                        {textInsights.tripCompletion.why}
                                    </p>
                                )}
                                {textInsights.tripCompletion.recommendation && (
                                    <p className="text-xs text-emerald-300/80 leading-relaxed">
                                        <span className="text-emerald-400 font-semibold">Recommendation: </span>
                                        {textInsights.tripCompletion.recommendation}
                                    </p>
                                )}
                            </div>

                            {/* ✅ VALIDATION BACKLOG */}
                            <div className="space-y-2">
                                <h4 className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Validation Backlog</h4>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    {textInsights.validationBacklog.message}
                                </p>
                                {textInsights.validationBacklog.why && (
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        <span className="text-slate-500 font-semibold">Why: </span>
                                        {textInsights.validationBacklog.why}
                                    </p>
                                )}
                                {textInsights.validationBacklog.recommendation && (
                                    <p className="text-xs text-emerald-300/80 leading-relaxed">
                                        <span className="text-emerald-400 font-semibold">Recommendation: </span>
                                        {textInsights.validationBacklog.recommendation}
                                    </p>
                                )}
                            </div>

                            {/* ✅ DRIVER */}
                            <div className="space-y-2">
                                <h4 className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Top Driver</h4>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    <strong className="text-white">{textInsights.drivers.topDriver}</strong> leads the team with{" "}
                                    <strong className="text-white">{textInsights.drivers.maxDriverTrips} handled trips</strong>.
                                </p>
                            </div>

                        </CardContent>
                    </Card>
                )}

                {/* 3. FUEL BALANCE MONITORING */}
                <Card className="bg-[#121829] border-slate-800 shadow-lg flex flex-col">
                    <div className="p-4 border-b border-slate-800 flex justify-between items-center">
                        <h3 className="font-bold text-white flex items-center gap-2">
                            <Fuel className="h-4 w-4 text-blue-500" /> Fuel Balance Monitoring
                        </h3>
                        <div className="relative w-56">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                            <Input placeholder="Search vehicle..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-8 h-8 text-xs bg-[#0b101c] border-slate-700 text-white rounded-lg" />
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-[#0b101c] text-slate-500">
                                <tr>
                                    <th className="px-3 py-2 font-medium">Vehicle</th>
                                    <th className="px-3 py-2 font-medium text-right">Balance</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/50">
                                {vehiclesLoading ? (
                                    <tr><td colSpan={2} className="px-3 py-6 text-center text-slate-500"><Loader2 className="h-4 w-4 animate-spin mx-auto" /></td></tr>
                                ) : paginatedVehicles.length === 0 ? (
                                    <tr><td colSpan={2} className="px-3 py-4 text-center text-slate-500">No vehicles found.</td></tr>
                                ) : (
                                    paginatedVehicles.map((v) => {
                                        const currentFuel = vehicleLedgerBalances[v.vehicle_id] !== undefined ? vehicleLedgerBalances[v.vehicle_id] : toNum(v.current_fuel_balance);
                                        const tankCap = toNum(v.tank_capacity) || 60;
                                        const fuelPct = tankCap > 0 ? Math.min(100, Math.max(0, (currentFuel / tankCap) * 100)) : 0;

                                        return (
                                            <tr key={v.vehicle_id} className="hover:bg-[#1a2235] transition-colors">
                                                <td className="px-3 py-3">
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-white text-sm truncate max-w-[180px]">{v.vehicle_model}</span>
                                                        <span className="font-mono text-[10px] text-slate-400">{v.plate_number}</span>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-right">
                                                    <div className="flex flex-col items-end gap-1">
                                                        <div className="font-bold text-white text-sm">
                                                            {currentFuel.toFixed(2)} <span className="text-slate-400 text-xs font-normal">/ {tankCap.toFixed(2)} L</span>
                                                        </div>
                                                        <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                                            <div className={cn("h-full rounded-full", fuelPct > 50 ? "bg-emerald-500" : fuelPct > 20 ? "bg-amber-500" : "bg-red-500")} style={{ width: `${Math.min(fuelPct, 100)}%` }} />
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        currentPage={fuelBalancePage}
                        totalPages={totalFuelBalancePages}
                        onPageChange={setFuelBalancePage}
                        totalItems={filteredVehicles.length}
                        pageSize={PAGE_SIZE}
                    />
                </Card>

                {/* 4. PENDING VALIDATION TABLE */}
                <Card className="bg-[#121829] border-slate-800 shadow-lg">
                    <CardHeader className="border-b border-slate-800 pb-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-white flex items-center gap-2">
                                    <FileCheck className="h-5 w-5 text-blue-500" /> Pending Validation
                                </CardTitle>
                                <p className="text-xs text-slate-400 mt-1">Trips completed by the driver, awaiting GSO validation.</p>
                            </div>
                            <Badge className="bg-blue-600 text-white">{pendingValidation.length} tickets</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm text-slate-300">
                                <thead className="bg-[#0b101c] text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">Date</th>
                                        <th className="px-4 py-3 font-medium">TT No.</th>
                                        <th className="px-4 py-3 font-medium">Vehicle</th>
                                        <th className="px-4 py-3 font-medium">Destination</th>
                                        <th className="px-4 py-3 font-medium">Driver</th>
                                        <th className="px-4 py-3 font-medium">Status</th>
                                        <th className="px-4 py-3 font-medium text-right">Distance (km)</th>
                                        <th className="px-4 py-3 font-medium text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/50">
                                    {validationLoading ? (
                                        <tr><td colSpan={8} className="text-center py-6"><Loader2 className="h-5 w-5 animate-spin mx-auto text-blue-500" /></td></tr>
                                    ) : paginatedValidation.length === 0 ? (
                                        <tr><td colSpan={8} className="text-center py-6 text-slate-500">No pending validations.</td></tr>
                                    ) : (
                                        paginatedValidation.map((trip) => {
                                            const isActive = ['in_transit', 'paused'].includes(trip.status?.toLowerCase());
                                            const isCompleted = ['completed', 'pending_gso_validation'].includes(trip.status?.toLowerCase());

                                            return (
                                                <tr key={trip.id || trip.trip_ticket_id} className="hover:bg-[#1a2235]">
                                                    <td className="px-4 py-3 whitespace-nowrap">{formatDateShort(trip.trip_date)}</td>
                                                    <td className="px-4 py-3 font-mono text-white">{getTicketNumber(trip)}</td>
                                                    <td className="px-4 py-3">{trip.vehicle?.plate_number || "N/A"}</td>
                                                    <td className="px-4 py-3 truncate max-w-[150px]">{trip.destination}</td>
                                                    <td className="px-4 py-3">{trip.driver_name || trip.driver?.user?.full_name || "N/A"}</td>
                                                    <td className="px-4 py-3"><StatusPill status={trip.status} /></td>
                                                    <td className="px-4 py-3 text-right font-bold text-white">
                                                        {isCompleted ? (trip.actual_distance_km || 0) : "-"}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <div className="flex gap-2 justify-center">
                                                            {isActive && (
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() => handleOpenOverrideDialog(trip)}
                                                                    className="bg-amber-600 hover:bg-amber-700 h-8 px-3 text-xs text-white"
                                                                >
                                                                    <Wrench className="h-3.5 w-3.5 mr-1" /> Override
                                                                </Button>
                                                            )}

                                                            {isCompleted && (
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() => handleOpenValidateDialog(trip)}
                                                                    className="bg-emerald-600 hover:bg-emerald-700 h-8 px-3 text-xs text-white"
                                                                >
                                                                    <Check className="h-3.5 w-3.5 mr-1" /> Validate
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                    <Pagination
                        currentPage={validationPage}
                        totalPages={totalValidationPages}
                        onPageChange={setValidationPage}
                        totalItems={pendingValidation.length}
                        pageSize={PAGE_SIZE}
                    />
                </Card>

                {/* 5. FUEL LEDGER TABLE (READ-ONLY) — NO FORCE BUTTON */}
                <Card className="bg-[#121829] border-slate-800 shadow-lg">
                    <CardHeader className="border-b border-slate-800 pb-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-white flex items-center gap-2">
                                    <Fuel className="h-5 w-5 text-blue-500" /> Fuel Ledger
                                </CardTitle>
                                <p className="text-xs text-slate-400 mt-1">Trip fuel consumption history. Click a row to view details & route.</p>
                            </div>
                            <Badge className="bg-slate-700 text-slate-200">{ledgerRows.length} entries</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm text-slate-300">
                                <thead className="bg-[#0b101c] text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">Date</th>
                                        <th className="px-4 py-3 font-medium">TT No.</th>
                                        <th className="px-4 py-3 font-medium">Vehicle</th>
                                        <th className="px-4 py-3 font-medium text-right">Beginning (L)</th>
                                        <th className="px-4 py-3 font-medium text-right">Fuel In (L)</th>
                                        <th className="px-4 py-3 font-medium text-right">Fuel Out (L)</th>
                                        <th className="px-4 py-3 font-medium text-right">Balance (L)</th>
                                        <th className="px-4 py-3 font-medium text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/50">
                                    {tripsLoading ? (
                                        <tr><td colSpan={8} className="text-center py-6"><Loader2 className="h-5 w-5 animate-spin mx-auto text-blue-500" /></td></tr>
                                    ) : paginatedLedger.length === 0 ? (
                                        <tr><td colSpan={8} className="text-center py-6 text-slate-500">No trip history yet.</td></tr>
                                    ) : (
                                        paginatedLedger.map((computed) => (
                                            <tr key={computed.displayId} className="hover:bg-[#1a2235] transition-colors">
                                                <td className="px-4 py-3 whitespace-nowrap">{formatDateShort(computed.displayDate)}</td>
                                                <td className="px-4 py-3 font-mono text-white">{computed.displayTicketNo}</td>
                                                <td className="px-4 py-3">{computed.vehicleString}</td>
                                                <td className="px-4 py-3 text-right text-slate-400">{computed.beginning}</td>
                                                <td className="px-4 py-3 text-right text-emerald-400">{computed.fuelIn !== null ? computed.fuelIn : "-"}</td>
                                                <td className="px-4 py-3 text-right text-red-400">{computed.fuelOut}</td>
                                                <td className="px-4 py-3 text-right font-bold text-white">{computed.balance}</td>
                                                <td className="px-4 py-3 text-center">
                                                    <div className="flex gap-2 justify-center">
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => handleOpenDetailDialog(computed)}
                                                            className="h-8 px-2 text-xs text-blue-400 hover:text-blue-300 hover:bg-blue-600/10"
                                                        >
                                                            <Eye className="h-3.5 w-3.5 mr-1" /> View
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                    <Pagination
                        currentPage={ledgerPage}
                        totalPages={totalLedgerPages}
                        onPageChange={setLedgerPage}
                        totalItems={ledgerRows.length}
                        pageSize={PAGE_SIZE}
                    />
                </Card>

               {/* 6. OVERRIDE DIALOG */}
<Dialog open={showOverrideDialog} onOpenChange={setShowOverrideDialog}>
    <DialogContent className="sm:max-w-md bg-[#121829] border-slate-800 text-white">
        <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
                <Wrench className="h-5 w-5 text-amber-500" /> Manual Override
            </h2>

            <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg text-xs text-amber-200">
                <p>This will force-complete the trip. Use this only if the driver's GPS failed or the phone lost battery.</p>
            </div>

            {/* Manual Distance */}
            <div>
                <label className="text-xs text-slate-400">Manual Distance (km)</label>
                <Input
                    type="number"
                    step="0.01"
                    value={overrideData.manual_distance_km}
                    onChange={(e) =>
                        setOverrideData((prev) => ({ ...prev, manual_distance_km: e.target.value }))
                    }
                    className="mt-1 bg-[#0b101c] border-slate-700 text-white"
                    placeholder="Enter distance from odometer..."
                />
            </div>

            {/* ✅ OVERRIDE REASON DROPDOWN */}
            <div>
                <label className="text-xs text-slate-400">
                    Reason for Override <span className="text-red-500">*</span>
                </label>
                <select
                    value={overrideData.override_reason}
                    onChange={(e) =>
                        setOverrideData((prev) => ({
                            ...prev,
                            override_reason: e.target.value,
                            // reset custom text when switching away from "Others"
                            override_custom:
                                e.target.value === OVERRIDE_CUSTOM ? prev.override_custom : "",
                        }))
                    }
                    className="mt-1 w-full bg-[#0b101c] border border-slate-700 text-white h-10 rounded-md px-3 text-sm outline-none focus:border-amber-500"
                >
                    <option value="" disabled>Select reason...</option>
                    {OVERRIDE_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                    ))}
                </select>
            </div>

            {/* ✅ CUSTOM TEXT (only when "Others" is selected) */}
            {overrideData.override_reason === OVERRIDE_CUSTOM && (
                <div>
                    <label className="text-xs text-slate-400">
                        Please specify <span className="text-red-500">*</span>
                    </label>
                    <Textarea
                        value={overrideData.override_custom}
                        onChange={(e) =>
                            setOverrideData((prev) => ({ ...prev, override_custom: e.target.value }))
                        }
                        className="mt-1 bg-[#0b101c] border-slate-700 text-white resize-none"
                        rows={3}
                        placeholder="Type your reason here..."
                        autoFocus
                    />
                </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
                <Button
                    variant="outline"
                    onClick={() => setShowOverrideDialog(false)}
                    className="border-slate-700 text-slate-300"
                >
                    Cancel
                </Button>
                <Button
                    onClick={handleConfirmOverride}
                    disabled={
                        forceCompleteMutation.isPending ||
                        !overrideData.override_reason ||
                        (overrideData.override_reason === OVERRIDE_CUSTOM &&
                            !overrideData.override_custom.trim())
                    }
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                    {forceCompleteMutation.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                        <Check className="h-4 w-4 mr-2" />
                    )}
                    Confirm Override
                </Button>
            </div>
        </div>
    </DialogContent>
</Dialog>

                {/* 7. VALIDATE DIALOG (Pending Validation ONLY) */}
                <Dialog open={showValidateDialog} onOpenChange={setShowValidateDialog}>
                    <DialogContent className="max-w-4xl bg-[#121829] border-slate-800 text-white">
                        <div className="space-y-4">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <FileCheck className="h-5 w-5 text-emerald-500" /> Review & Validate Trip
                            </h2>

                            {renderSegmentBadges()}

                            {selectedTicket && (
                                <div className="grid grid-cols-2 gap-4 text-sm bg-slate-800/30 p-4 rounded-xl">
                                    <div>
                                        <p className="text-slate-400">TT No.</p>
                                        <p className="font-mono text-white">{getTicketNumber(selectedTicket)}</p>
                                    </div>
                                    <div>
                                        <p className="text-slate-400">Destination</p>
                                        <p className="text-white">{selectedTicket.destination || "N/A"}</p>
                                    </div>
                                    <div>
                                        <p className="text-slate-400">Driver</p>
                                        <p className="text-white">{selectedTicket.driver_name || "N/A"}</p>
                                    </div>
                                    <div>
                                        <p className="text-slate-400">Distance</p>
                                        <p className="text-white">{selectedTicket.actual_distance_km || 0} km</p>
                                    </div>
                                </div>
                            )}

                            <div className="h-[300px] rounded-lg overflow-hidden border border-slate-700 relative">
                                {loadingRoute ? (
                                    <div className="flex items-center justify-center h-full"><Loader2 className="h-6 w-6 animate-spin text-blue-500" /></div>
                                ) : routeCoordinates.length > 0 ? (
                                    <MapContainer center={routeCoordinates[0]} zoom={14} style={{ height: "100%", width: "100%" }}>
                                        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                                        <MapBounds coords={routeCoordinates} />
                                        {renderSegments()}
                                        {isReplaying && (
                                            <ReplayMarker
                                                segments={routeSegments.length > 0 ? routeSegments : [{ coords: routeCoordinates }]}
                                                replayIndex={replayIndex}
                                                icon={icons.vehicle}
                                            />
                                        )}
                                    </MapContainer>
                                ) : (
                                    <div className="flex items-center justify-center h-full text-slate-500">No route data available</div>
                                )}

                                {routeCoordinates.length > 0 && (
                                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between z-[400]">
                                        <Button
                                            size="sm"
                                            onClick={() => isReplaying ? handleStopReplay() : startReplay(routeSegments.length > 0 ? routeSegments : [{ coords: routeCoordinates }], replaySpeed)}
                                            className={cn("shadow-lg", isReplaying ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700")}
                                        >
                                            {isReplaying ? <Square className="h-4 w-4 mr-1" /> : <Play className="h-4 w-4 mr-1" />}
                                            {isReplaying ? "Stop" : "Replay"}
                                        </Button>

                                        {renderReplayControls()}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setShowValidateDialog(false)}
                                    className="border-slate-700 text-white hover:bg-slate-800"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    onClick={() => {
                                        const ticketId = selectedTicket?.displayId || selectedTicket?.id || selectedTicket?.trip_ticket_id;
                                        if (ticketId) validateMutation.mutate({ ticketId });
                                    }}
                                    disabled={validateMutation.isPending}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    {validateMutation.isPending ? (
                                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Validating...</>
                                    ) : (
                                        <><Check className="h-4 w-4 mr-2" /> Validate & Close</>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>

                {/* 8. DETAIL DIALOG (Ledger — READ ONLY) */}
                <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
                    <DialogContent className="max-w-4xl bg-[#121829] border-slate-800 text-white">
                        <div className="space-y-4">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <Eye className="h-5 w-5 text-blue-500" /> Trip Details & Route
                            </h2>

                            {renderSegmentBadges()}

                            {detailTicket && (
                                <div className="grid grid-cols-2 gap-4 text-sm bg-slate-800/30 p-4 rounded-xl">
                                    <div><p className="text-slate-400">TT No.</p><p className="font-mono text-white">{detailTicket.displayTicketNo || getTicketNumber(detailTicket)}</p></div>
                                    <div><p className="text-slate-400">Destination</p><p className="text-white">{detailTicket.destination || "N/A"}</p></div>
                                    <div><p className="text-slate-400">Distance</p><p className="text-white">{detailTicket.actual_distance_km || detailTicket.distanceKm || 0} km</p></div>
                                    <div><p className="text-slate-400">Status</p><StatusPill status={detailTicket.status} /></div>
                                </div>
                            )}

                            <div className="h-[350px] rounded-lg overflow-hidden border border-slate-700 relative">
                                {loadingRoute ? (
                                    <div className="flex items-center justify-center h-full"><Loader2 className="h-6 w-6 animate-spin text-blue-500" /></div>
                                ) : routeCoordinates.length > 0 ? (
                                    <MapContainer center={routeCoordinates[0]} zoom={14} style={{ height: "100%", width: "100%" }}>
                                        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                                        <MapBounds coords={routeCoordinates} />
                                        {renderSegments()}
                                        {isReplaying && (
                                            <ReplayMarker
                                                segments={routeSegments.length > 0 ? routeSegments : [{ coords: routeCoordinates }]}
                                                replayIndex={replayIndex}
                                                icon={icons.vehicle}
                                            />
                                        )}
                                    </MapContainer>
                                ) : (
                                    <div className="flex items-center justify-center h-full text-slate-500">No route data available</div>
                                )}

                                {routeCoordinates.length > 0 && (
                                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between z-[400]">
                                        <Button
                                            size="sm"
                                            onClick={() => isReplaying ? handleStopReplay() : startReplay(routeSegments.length > 0 ? routeSegments : [{ coords: routeCoordinates }], replaySpeed)}
                                            className={cn("shadow-lg", isReplaying ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700")}
                                        >
                                            {isReplaying ? <Square className="h-4 w-4 mr-1" /> : <Play className="h-4 w-4 mr-1" />}
                                            {isReplaying ? "Stop" : "Replay"}
                                        </Button>

                                        {renderReplayControls()}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end">
                                <Button variant="outline" onClick={() => setShowDetailDialog(false)} className="border-slate-700 text-white hover:bg-slate-800">
                                    Close
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
};

export default GsoDashboard;