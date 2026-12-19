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

// Phase 11 C3: staff/admin read their own snapshot, ambulances and transfers, and handle transfers for their hospital.
permit (principal, action in [Action::"readCapacity", Action::"handleTransfers"], resource is Hospital)
when { (principal.role == "hospital_staff" || principal.role == "hospital_admin")
       && principal.scopeId == resource.hospitalId };
