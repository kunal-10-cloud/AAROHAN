// Aarohan permissions. Principal: User {role, scopeId, status}. Resources carry the attributes each rule reads.

// Citizens manage only their own household (resource.ownerId) and can raise SOS.
permit (principal, action in [Action::"readHousehold", Action::"writeHousehold"], resource is Household)
when { principal.role == "citizen" && principal has sub && resource.ownerId == principal.sub };

permit (principal, action == Action::"createSos", resource)
when { principal.role == "citizen" };

// Any signed-in user can look up hospitals and capacity (public-facing "find help").
permit (principal, action == Action::"findHospitals", resource);

// Staff and admins update capacity and handle SOS only for their own hospital.
permit (principal, action in [Action::"updateCapacity", Action::"readSos", Action::"ackSos"], resource is Hospital)
when { (principal.role == "hospital_staff" || principal.role == "hospital_admin")
       && principal.scopeId == resource.hospitalId };

// District officers read hospitals in their district.
permit (principal, action in [Action::"readCapacity", Action::"readSos"], resource is Hospital)
when { principal.role == "district_officer" && principal.scopeId == resource.districtId };

// Health authority is read-only for its state.
permit (principal, action in [Action::"readCapacity", Action::"readSos"], resource is Hospital)
when { principal.role == "health_authority" && principal.scopeId == resource.stateId };

// Super-admin approves accounts.
permit (principal, action == Action::"approveAccount", resource)
when { principal.role == "super_admin" };

// Nobody except citizens acts before approval.
forbid (principal, action, resource)
when { principal.status != "approved" && principal.role != "citizen" };

// Hospital admins approve or reject staff sign-ups for their own hospital (D-13). Super-admin is covered above.
permit (principal, action == Action::"approveAccount", resource is Account)
when { principal.role == "hospital_admin" && (resource.role == "hospital_staff" || resource.role == "ambulance_crew")
       && principal.scopeId == resource.scopeId };
// District overview (read-only): officers for their own district, health authority for its state.
permit (principal, action == Action::"readDistrict", resource is District)
when { (principal.role == "district_officer" && principal.scopeId == resource.districtId)
       || (principal.role == "health_authority" && principal.scopeId == resource.stateId) };
// Surge forecasts (Phase 5): staff/admin their own hospital; officers their district; authority their state.
permit (principal, action == Action::"readForecast", resource is Hospital)
when { (principal.role == "hospital_staff" || principal.role == "hospital_admin")
       && principal.scopeId == resource.hospitalId };

permit (principal, action == Action::"readForecast", resource)
when { principal.role == "district_officer" && resource has districtId && principal.scopeId == resource.districtId };

permit (principal, action == Action::"readForecast", resource)
when { principal.role == "health_authority" && resource has stateId && principal.scopeId == resource.stateId };

// Phase 11 C3: staff/admin read their own snapshot, ambulances and transfers, and handle transfers for their hospital.
permit (principal, action in [Action::"readCapacity", Action::"handleTransfers"], resource is Hospital)
when { (principal.role == "hospital_staff" || principal.role == "hospital_admin")
       && principal.scopeId == resource.hospitalId };

// Catchment demand: aggregate counts of registered users near a hospital (small counts suppressed in core).
permit (principal, action == Action::"readCatchment", resource is Hospital)
when { ((principal.role == "hospital_staff" || principal.role == "hospital_admin") && principal.scopeId == resource.hospitalId)
       || (principal.role == "district_officer" && principal.scopeId == resource.districtId)
       || (principal.role == "health_authority" && principal.scopeId == resource.stateId) };

// Ambulances: staff/admin and their hospital's ambulance crew see the fleet and switch an ambulance's status.
// Crew can do nothing else (adding or editing an ambulance needs updateCapacity).
permit (principal, action in [Action::"readAmbulances", Action::"setAmbulanceStatus"], resource is Hospital)
when { (principal.role == "hospital_staff" || principal.role == "hospital_admin" || principal.role == "ambulance_crew")
       && principal.scopeId == resource.hospitalId };
