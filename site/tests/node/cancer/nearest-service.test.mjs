import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presentNearestService } from '../../../src/cancer/map/nearest-service.ts';
import { nearbyServices } from '../../../src/cancer/profile/access-rows.ts';

const service = (distance_km, radiotherapy_distance_km = distance_km, up_to_50_km = distance_km <= 50) => ({ distance_km, up_to_50_km, radiotherapy_distance_km });
const own = band => ({ band, regional: false });
const NONE = own(null);

test('without a service nearby, says so and how far the nearest one is', () => {
  for (const band of ['up_to_50', 'over_200', null]) {
    assert.equal(presentNearestService(service(188.204), own(band)).sentence, 'Não há serviço habilitado a até 50 km. O mais próximo fica a 188 km.');
  }
});

test('with a service nearby and a typical distance beyond 50 km, the two facts are side by side, without a reason', () => {
  for (const band of ['from_50_to_100', 'from_100_to_200', 'over_200']) {
    assert.equal(presentNearestService(service(48.2), own(band)).sentence,
      'Há serviço habilitado a 48 km, mas pelo menos metade dos casos começou o tratamento a mais de 50 km.');
  }
  assert.equal(presentNearestService(service(0), own('over_200')).sentence,
    'Há serviço habilitado no seu município, mas pelo menos metade dos casos começou o tratamento a mais de 50 km.');
});

test('with a service nearby and a typical distance up to 50 km, or none, only the distance of the service', () => {
  for (const band of ['up_to_50', null]) {
    assert.equal(presentNearestService(service(48.2), own(band)).sentence, 'Há serviço habilitado a 48 km.');
    assert.equal(presentNearestService(service(0), own(band)).sentence, 'Há serviço habilitado no seu município.');
  }
});

test('the distance never reads as the opposite of the 50 km fact', () => {
  const sentence = km => presentNearestService(service(km), NONE).sentence;
  for (const km of [50.004, 50.01, 50.041]) assert.equal(sentence(km), 'Não há serviço habilitado a até 50 km. O mais próximo fica a pouco mais de 50 km.');
  assert.match(sentence(50.284), /fica a 50,3 km\.$/);
  assert.match(sentence(100.284), /fica a 100,3 km\.$/);
  assert.match(sentence(200.021), /fica a pouco mais de 200 km\.$/);
  assert.equal(sentence(50), 'Há serviço habilitado a 50 km.');
  assert.equal(sentence(49.996), 'Há serviço habilitado a 50 km.');
  // Published as 50.000 but decided, before the rounding, as beyond the 50 km.
  assert.match(presentNearestService(service(50, 50, false), NONE).sentence, /pouco mais de 50 km\.$/);
});

test('the nearest radiotherapy has its own distance', () => {
  const radiotherapy = (...km) => presentNearestService(service(...km), NONE).radiotherapy;
  assert.equal(radiotherapy(0, 82.2), 'A radioterapia mais próxima fica a 82 km do seu município.');
  assert.equal(radiotherapy(0, 0), 'Há radioterapia habilitada no seu município.');
  assert.equal(radiotherapy(50.004), 'A radioterapia mais próxima fica a pouco mais de 50 km do seu município.');
});

test('beside regional data, says that the service is measured from the municipality itself', () => {
  assert.equal(presentNearestService(service(48.2), { band: 'over_200', regional: true }).note,
    'A distância do serviço é a do seu município; os casos são de toda a região.');
  assert.equal(presentNearestService(service(48.2), own('over_200')).note, null);
});

test('beside regional data, the sentence alone says that the distance is of the municipality', () => {
  const sentence = (km, band) => presentNearestService(service(km), { band, regional: true }).sentence;
  assert.equal(sentence(188.2, 'over_200'), 'Não há serviço habilitado a até 50 km do município. O mais próximo fica a 188 km.');
  assert.equal(sentence(48.2, 'over_200'), 'Há serviço habilitado a 48 km do município, mas pelo menos metade dos casos começou o tratamento a mais de 50 km.');
  assert.equal(sentence(0, 'up_to_50'), 'Há serviço habilitado no seu município.');
});

test('Onde se tratar and the nearest service say the same at the 50 km', () => {
  const list = distance_km => ({
    municipalities: { 260640: [{ cnes: '1', distance_km }] },
    facilities: { 1: { cnes: '1', name: 'SERVICO', municipality: '260410', municipality_name: 'Caruaru', uf: 'PE', habilitations: [{ code: '1712', label: 'CACON' }] } },
  });
  const listed = (distance_km, nearest) => nearbyServices(list(distance_km), '260640', nearest).shown[0].distance;
  assert.equal(listed(50, service(50.01)), 'pouco mais de 50 km');
  assert.equal(listed(50.3, service(50.284)), '50,3 km');
  assert.equal(listed(82.2, service(82.204)), '82,2 km');
  assert.equal(listed(50, service(49.996)), '50 km');
  assert.equal(listed(100, service(54.446, 100.023)), 'pouco mais de 100 km', 'the nearest radiotherapy');
  assert.equal(listed(100, service(37.201, 99.973)), '100 km');
  assert.equal(listed(0.4, service(0.41)), '0,4 km');
});
