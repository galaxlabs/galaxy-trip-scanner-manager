import test from 'node:test';
import assert from 'node:assert/strict';
import { tripPrintDetails, vehicleTypeLabel } from '../services/tripPrintDetails.js';

test('resolves driver residency and vehicle details from their Frappe documents', () => {
  const details = tripPrintDetails({ assigned_vehicle: '9673 RSA' }, {
    documents: [{ document_type: 'Iqama No', document_no: '2503663276' }],
  }, { make: 'Hundayi', model: 'Strex', license_plate: '9673 RSA', documents: [] });
  assert.equal(details.id_no, '2503663276');
  assert.equal(vehicleTypeLabel(details), 'Hundayi Strex (9673 RSA)');
  assert.equal(details.reg_no, '');
});

test('uses available cached details offline and never invents registration numbers', () => {
  const details = tripPrintDetails({ id_no: 'OTHER-ID', make: 'Other', model: 'Bus', assigned_vehicle: 'OTHER-PLATE' });
  assert.equal(details.id_no, 'OTHER-ID');
  assert.equal(vehicleTypeLabel(details), 'Other Bus (OTHER-PLATE)');
  assert.equal(details.reg_no, '');
});
