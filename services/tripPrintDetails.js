export function tripPrintDetails(trip, staff = {}, vehicle = {}) {
  const residency = (staff.documents || []).find((row) => row.document_type === 'Iqama No')?.document_no;
  const registration = (vehicle.documents || []).find((row) => row.document_type === 'Registration No')?.document_no;
  return {
    id_no: residency || trip.id_no || '',
    make: vehicle.make || trip.make || '',
    model: vehicle.model || trip.model || '',
    no_plate: vehicle.license_plate || trip.no_plate || trip.assigned_vehicle || '',
    reg_no: registration || trip.reg_no || '',
  };
}

export function vehicleTypeLabel(trip) {
  const description = [trip.make, trip.model].filter(Boolean).join(' ');
  const plate = trip.no_plate || trip.assigned_vehicle || '';
  return description ? `${description}${plate ? ` (${plate})` : ''}` : plate;
}
