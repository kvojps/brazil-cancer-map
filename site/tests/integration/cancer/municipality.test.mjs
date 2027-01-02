import assert from 'node:assert/strict';
import { test, before } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { presentDisplacement } from '../../../src/cancer/map/nearest-service.ts';
import { municipalityPath } from '../../../src/cancer/profile/profile.ts';

const listing = JSON.parse(readFileSync(new URL('../../../public/dados/municipalities.json', import.meta.url)));
/** What a person reads: the text without the markup. */
const readable = html => html.replace(/<[^>]+>/g, '');
const page = (m) => readFileSync(new URL(`../../../dist${municipalityPath(m)}index.html`, import.meta.url), 'utf8');
before(() => execFileSync('npm', ['run', 'build'], { cwd: new URL('../../..', import.meta.url), stdio: 'pipe', maxBuffer: 10 * 1024 * 1024 }));

test('the home page describes itself with the positioning phrase, and a municipal page does not', () => {
  const description = /<meta name="description" content="([^"]*)"/;
  const home = readFileSync(new URL('../../../dist/index.html', import.meta.url), 'utf8');
  assert.equal(home.match(description)?.[1], 'Veja como está o cuidado com o câncer em cada município do Brasil, e o que pode melhorar.');
  assert.doesNotMatch(page(listing.municipalities.find(m => m.code === '261160')), description);
});

const manifest = JSON.parse(readFileSync(new URL('../../../public/dados/manifest.json', import.meta.url)));
test('mammography is rendered from the published profile with its ratio, reference and approved action', {
  skip: !manifest.indicators.mammography && 'Initial SISCAN data load is pending; see cancer spec, section 4.',
}, () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  const profile = JSON.parse(readFileSync(new URL('../../../public/dados/profiles/PE.json', import.meta.url)));
  const mammography = profile.indicators.mammography.all;
  const entry = mammography.municipalities[municipality.code];
  const { line, body: html } = row(municipality, 'all', 'mammography', 'deteccao');
  const [sight, explanation] = [html.split('Ver a evolução')[0], html.split('Entenda este número')[1]];
  assert.match(line, new RegExp(`^Mamografia, 50 a 69 anos ${Math.round(entry.value * 100)}% (Menos de 25%|25% a 50%|50% até a meta|100% ou mais) · \\S`));
  assert.ok(readable(sight).includes(`Foram feitas ${Math.round(entry.value * 100)}% das mamografias esperadas.`));
  assert.match(sight, /Referência: 100% das mamografias esperadas — meta\./);
  assert.doesNotMatch(sight, /50 a 74/);
  assert.match(explanation, /Este indicador acompanha exames entre 50 e 69 anos/);
  assert.match(explanation, /Conta exames realizados no SUS, não mulheres únicas/);
  assert.match(html, /<meter[^>]+max="1"/);
  assert.match(explanation, /A orientação atual do SUS abrange 50 a 74 anos/);
  assert.match(html, /Converse na UBS sobre quando fazer a mamografia/);
  assert.match(html, /Informe sua idade, seu histórico e qualquer alteração nas mamas/);
  assert.match(html, /\/metodologia\/#mamografia/);
  assert.doesNotMatch(html, /A orientação atual do SUS é o rastreamento de mulheres/);
  for (const point of mammography.series[entry.series_id]) assert.ok(html.includes(`<th scope="row">${point.year}</th>`));
  const all = JSON.parse(readFileSync(new URL('../../../public/dados/map/mammography/all.json', import.meta.url)));
  const breast = JSON.parse(readFileSync(new URL('../../../public/dados/map/mammography/breast.json', import.meta.url)));
  assert.equal(Object.keys(all.municipalities).length, listing.municipalities.length);
  assert.deepEqual(all.municipalities, breast.municipalities);
  assert.equal(all.municipalities[municipality.code].value, entry.value);
});

test('every municipality has a static page with four axes and the treatment action', () => {
  assert.equal(readdirSync(new URL('../../../dist/municipio/', import.meta.url)).length, listing.municipalities.length);
  const html = readFileSync(new URL('../../../dist/municipio/110020-porto-velho/index.html', import.meta.url), 'utf8');
  assert.match(html, /Casos tratados com quimioterapia ou radioterapia: % que começou em até 60 dias/);
  const axes = ['Acesso ao tratamento', 'Detecção precoce', 'Prevenção', 'Panorama'].map(label => html.indexOf(`>${label}</summary>`));
  assert.ok(axes.every((position, i) => position >= 0 && (i === 0 || position > axes[i - 1])));
  assert.match(html, /Conheça seus direitos e acompanhe seu encaminhamento/);
  assert.match(html, /Como calculamos/);
  assert.match(html, /2026-10-17/);
  assert.match(html, /stroke-dasharray="6 4"/);
  assert.match(html, /2025.*provisório/s);
});

function example(origin, cancerType = 'all', band, indicator = 'within_60_days') {
  for (const file of readdirSync(new URL('../../../public/dados/profiles/', import.meta.url))) {
    const profile = JSON.parse(readFileSync(new URL(`../../../public/dados/profiles/${file}`, import.meta.url)));
    const treatment = profile.indicators[indicator][cancerType];
    for (const [code, entry] of Object.entries(treatment.municipalities)) {
      if (entry.origin === origin && (!band || entry.quality_band === band)) {
        return { treatment, entry, municipality: listing.municipalities.find(m => m.code === code) };
      }
    }
  }
  throw new Error(`No published example for ${origin}/${cancerType}/${band}`);
}
function card(municipality, cancerType) {
  return page(municipality).split(`data-cancer-type="${cancerType}"`)[1].split('data-cancer-type=')[0];
}
/** One row out of the HTML that starts at it: `line` is what it says closed, and `body` what it adds open. */
function rowParts(html) {
  const end = html.indexOf('</summary>');
  return { line: readable(html.slice(html.indexOf('<summary>'), end)).replace(/\s+/g, ' ').trim(), body: html.slice(end) };
}
/** An Eixo from the section of a cancer type on. */
const ofType = (municipality, axis, cancerType) => page(municipality).split(`id="${axis}"`)[1].split('data-profile-axis')[1].split(`data-cancer-type="${cancerType}"`)[1];
/** One row of an Eixo. */
function row(municipality, cancerType, subject, axis = 'acesso') {
  return rowParts(ofType(municipality, axis, cancerType).split(`data-profile-row="${subject}"`)[1].split(/data-profile-row=|class="axis-notice"/)[0]);
}
/** What Prevenção shows for a cancer type: its rows by subject, in order, and the HTML of them all. */
function prevention(municipality, cancerType) {
  const html = page(municipality).split('id="prevencao"')[1].split('id="panorama"')[0].split(`data-cancer-type="${cancerType}"`)[1].split(/data-cancer-type=|class="axis-notice"/)[0];
  const rows = html.split(/(?=<details class="subject-row")/).slice(1);
  return {
    html, rows: Object.fromEntries(rows.map(text => [text.match(/data-profile-row="([^"]+)"/)[1], rowParts(text)])),
    open: rows.filter(text => /^<details[^>]* open/.test(text)).map(text => text.match(/data-profile-row="([^"]+)"/)[1]),
  };
}
/** One row of Panorama, with `sight` as what the open row shows with no other control. */
function panoramaRow(municipality, cancerType, subject) {
  const axis = page(municipality).split('id="panorama"')[1];
  const parts = rowParts(axis.split(`data-cancer-type="${cancerType}"`)[1].split(`data-profile-row="${subject}"`)[1].split(/data-profile-row=|data-cancer-type=|class="axis-notice"/)[0]);
  return { ...parts, sight: readable(parts.body.split('<details')[0]) };
}
const percent = (value) => `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

test('the static page has the Situação and the Tendência together, with the HPV explaining its short series', () => {
  const { line, body } = row(listing.municipalities.find(m => m.code === '261160'), 'all', 'within_60_days');
  assert.match(line, /^Tratamento em até 60 dias \d+% em 2022–2024 · 25% a 50% · \S/);
  assert.match(readable(body), /Situação: 25% a 50%/);
  assert.match(readable(body), /Tendência 2015–2024: /);
  const hpv = prevention(listing.municipalities.find(m => m.code === '261160'), 'all').rows.hpv;
  assert.match(hpv.line, /^Vacina HPV, 9 a 14 anos \d+% .+ · Série curta, ainda sem direção$/);
  const text = readable(hpv.body);
  assert.match(text, /\d+(,\d)?% das crianças e adolescentes de 9 a 14 anos receberam a vacina\. A meta é 90%\./);
  assert.match(text, /Situação: /);
  assert.match(text, /Tendência: Série curta, ainda sem direção/);
});

test('where to treat shows published facilities and explains regulated access without JavaScript', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  const profile = JSON.parse(readFileSync(new URL('../../../public/dados/profiles/PE.json', import.meta.url)));
  const html = page(municipality);
  assert.match(html, /Saiba como chegar ao atendimento especializado/);
  assert.match(html, /A regulação.*define o hospital/);
  assert.match(html, /paciente não escolhe/);
  const { line, body } = row(municipality, 'all', 'where_to_treat');
  const nearby = profile.where_to_treat.municipalities['261160'];
  assert.equal(line, `Onde se tratar No seu município ${profile.where_to_treat.facilities[nearby[0].cnes].name}`);
  assert.match(body, /aproximada.*municípios/s);
  assert.ok(nearby.length > 0);
  for (const entry of nearby) {
    const facility = profile.where_to_treat.facilities[entry.cnes];
    assert.ok(body.includes(facility.name));
    assert.ok(body.includes(facility.municipality_name));
    assert.ok(body.includes(`CNES ${facility.cnes}`));
    for (const habilitation of facility.habilitations) assert.ok(body.includes(habilitation.label));
  }
  const sight = body.split('<details')[0];
  assert.match(sight, /Distância em linha reta\. A regulação define o serviço\./);
  assert.doesNotMatch(body, /<meter|Referência:|Tendência:/);
});

test('three services are in sight, and a fourth with radiotherapy when none of them has it', () => {
  // Garanhuns has it in the third (UNACON 1707); Triunfo's nearest with radiotherapy comes after the three.
  const services = code => row(listing.municipalities.find(m => m.code === code), 'all', 'where_to_treat').body.split('Distância em linha reta')[0].match(/<li>.*?<\/li>/gs).map(readable);
  const garanhuns = services('260600');
  assert.equal(garanhuns.length, 3);
  assert.match(garanhuns[0], /CASA DE SAUDE PERPETUO SOCORRO\s+Garanhuns \(PE\) · No seu município$/m);
  assert.match(garanhuns[2], /CHAMA\s+Arapiraca \(AL\) · 9\d,\d km · Com radioterapia/);
  const triunfo = services('261570');
  assert.deepEqual(triunfo.map(text => text.includes('Com radioterapia')), [false, false, false, true]);
});

const flowOf = type => JSON.parse(readFileSync(new URL(`../../../public/dados/treatment_flow/${type}.json`, import.meta.url)));
const flowRow = (code, cancerType) => row(listing.municipalities.find(m => m.code === code), cancerType, 'treatment_flow');
const cancerTypeNames = { all: 'Todos os cânceres', breast: 'Mama', cervix: 'Colo do útero', prostate: 'Próstata', colorectal: 'Colorretal', lung: 'Pulmão' };
const placeName = code => { const { name, uf } = listing.municipalities.find(m => m.code === code); return `${name} (${uf})`; };
const TFD = /<h4>Vai se tratar em outra cidade\?<\/h4>\s*<p>Pergunte sobre o Tratamento Fora de Domicílio \(TFD\)\.<\/p>/;

test('every cancer type says where the residents start treatment, beside where to treat, with the TFD action', () => {
  for (const cancerType of Object.keys(cancerTypeNames)) {
    const flow = flowOf(cancerType);
    const { line, body: html } = flowRow('261160', cancerType);
    const text = readable(html);
    const recife = flow.municipalities['261160'];
    assert.equal(recife.origin, 'municipality');
    assert.match(line, /^Onde os moradores daqui começam o tratamento\? No próprio município pelo menos metade dos casos · Recife \(PE\), seu município: (mais de )?\d+%$/);
    for (const { municipality, percent } of recife.destinations) {
      assert.ok(text.includes(placeName(municipality)));
      if (percent > 0 && percent < 100) assert.ok(text.includes(`${percent}%`));
    }
    assert.ok(text.includes(`Casos tratados com quimioterapia ou radioterapia em ${flow.period.value_years.join('–')}.`));
    assert.ok(readable(html.split('<details')[0]).includes('Mostra onde o tratamento começou, sem contar cirurgias. Não é indicação de onde se tratar. O dado não conta quantas viagens foram feitas.'), 'in sight');
    assert.ok(readable(html.split('<details')[0]).includes('Pelo menos metade dos casos começou o tratamento no próprio município.'), 'in sight');
    assert.match(text, /Mostra onde o tratamento começou, com quimioterapia ou radioterapia.*Cirurgias não entram\./);
    assert.match(text, /Os destinos não são indicação de onde se tratar: a regulação define o serviço\./);
    assert.match(html, TFD);
    assert.doesNotMatch(html, /Ver a evolução|<meter|Situação:|Tendência:|Referência:/);
  }
  const html = page(listing.municipalities.find(m => m.code === '261160'));
  const axis = html.slice(html.indexOf('id="acesso"'), html.indexOf('id="deteccao"'));
  assert.ok(axis.lastIndexOf('data-profile-row="treatment_flow"') < axis.indexOf('data-profile-row="where_to_treat"'));
  assert.equal(axis.split('Informação geral. A equipe de saúde orienta o cuidado indicado para você.').length, 2, 'the notice appears once');
  assert.equal(axis.split('data-profile-row="within_60_days"').length, 7);
  assert.equal((axis.match(/<details class="subject-row"[^>]* open/g) ?? []).length, 6, 'each type opens its 60 dias');
});

test('the typical distance is read in every cancer type, with the distance of each destination', () => {
  const flow = flowOf('all');
  const [code, entry] = Object.entries(flow.municipalities).find(([, { distance_band: band }]) => band === 'over_200');
  const { line, body } = flowRow(code, 'all');
  const km = value => `${Math.round(value).toLocaleString('pt-BR')} km`;
  const [main] = entry.destinations;
  assert.ok(line.includes(`? ${km(entry.typical_distance_km)} distância típica · `));
  const text = readable(body);
  assert.ok(text.includes(`Distância típica: ${km(entry.typical_distance_km)}. Metade dos casos começou o tratamento a essa distância ou mais, em linha reta.`));
  if (main.municipality !== code) assert.ok(text.includes(`${placeName(main.municipality)}, a ${km(main.distance_km)}`));
});

test('the volume is read in the band of the region, "na região" also beside a distance of the municipality', () => {
  const flow = flowOf('all');
  const words = { under_50: 'menos de 50', from_50_to_100: 'de 50 a 100', from_100_to_300: 'de 100 a 300', from_300: '300 ou mais' };
  for (const origin of ['municipality', 'immediate_region']) for (const [band, text] of Object.entries(words)) {
    const place = listing.municipalities.find(m => flow.municipalities[m.code].origin === origin && flow.immediate_regions[m.immediate_region].volume_band === band);
    const shown = readable(flowRow(place.code, 'all').body.split('<details')[0]);
    const sentence = `Na região, ${text} casos por ano começaram o tratamento a mais de 50 km.`;
    assert.ok(shown.includes(sentence), `${place.name}: ${sentence}`);
    assert.ok(shown.indexOf(sentence) > shown.search(/Distância típica: |Pelo menos metade dos casos/), 'after the distance');
  }
  const none = listing.municipalities.find(m => flow.municipalities[m.code].origin === 'insufficient');
  assert.doesNotMatch(readable(flowRow(none.code, 'all').body), /casos por ano começaram/);
});

const nearestServices = JSON.parse(readFileSync(new URL('../../../public/dados/nearest_services.json', import.meta.url)));

test('the nearest service is read beside the typical distance, always of the municipality itself', () => {
  const flow = flowOf('all');
  const find = wanted => Object.keys(flow.municipalities).find(code => {
    const entry = flow.municipalities[code];
    const { distance_band: band } = entry.origin === 'immediate_region' ? flow.immediate_regions[entry.immediate_region] : entry;
    return wanted(nearestServices.municipalities[code], entry.origin, band);
  });
  const sight = code => readable(flowRow(code, 'all').body.split('<details')[0]);
  const km = value => `${Math.round(value).toLocaleString('pt-BR')} km`;
  const but = ', mas pelo menos metade dos casos começou o tratamento a mais de 50 km.';
  const note = 'A distância do serviço é a do seu município; os casos são de toda a região.';
  const near = ({ distance_km: distance }) => distance >= 1 && distance < 50;

  for (const origin of ['municipality', 'immediate_region']) {
    const farther = find((service, from, band) => near(service) && from === origin && band === 'over_200') ?? find((service, from, band) => near(service) && from === origin && band === 'from_50_to_100');
    const from = origin === 'immediate_region' ? ' do município' : '';
    assert.ok(sight(farther).includes(`Há serviço habilitado a ${km(nearestServices.municipalities[farther].distance_km)}${from}${but}`));
    assert.equal(sight(farther).includes(note), origin === 'immediate_region');
    const close = find((service, from, band) => near(service) && from === origin && band === 'up_to_50');
    assert.ok(sight(close).includes(`Há serviço habilitado a ${km(nearestServices.municipalities[close].distance_km)}${from}.`));
    assert.ok(!sight(close).includes(but));
  }
  for (const wanted of [({ distance_km: distance }) => distance > 100, ({ distance_km: distance }, origin) => distance > 100 && origin === 'insufficient']) {
    const code = find(wanted);
    const { distance_km: distance, radiotherapy_distance_km: radiotherapy } = nearestServices.municipalities[code];
    const from = flow.municipalities[code].origin === 'immediate_region' ? ' do município' : '';
    assert.ok(sight(code).includes(`Não há serviço habilitado a até 50 km${from}. O mais próximo fica a ${km(distance)}.`));
    assert.ok(sight(code).includes(`A radioterapia mais próxima fica a ${km(radiotherapy)} do seu município.`));
  }
});

test('at 50 km and a few metres, the row of the residents and Onde se tratar agree', () => {
  for (const code of ['260640', '316520', '410670']) {
    const { distance_km: distance, up_to_50_km: nearby } = nearestServices.municipalities[code];
    assert.ok(distance > 50 && distance < 50.05 && !nearby, code);
    assert.ok(readable(flowRow(code, 'all').body).replace('50 km do município. O mais', '50 km. O mais').includes('Não há serviço habilitado a até 50 km. O mais próximo fica a pouco mais de 50 km.'), code);
    assert.doesNotMatch(readable(flowRow(code, 'all').body.split('A distância do serviço é')[0]), /, a 50 km/, code);
    assert.match(row(listing.municipalities.find(m => m.code === code), 'all', 'where_to_treat').line, /^Onde se tratar pouco mais de 50 km /);
  }
});

test('a little beyond a cut, the destination and the nearest service read as the typical distance does', () => {
  const sight = (code, type) => readable(flowRow(code, type).body.split('<details')[0]);
  const lencois = sight('352680', 'all');
  assert.match(lencois, /Distância típica: 50,4 km\./);
  assert.match(lencois, /Jaú \(SP\), a 50,4 km/);
  const campoVerde = sight('510267', 'all');
  assert.match(campoVerde, /Distância típica: 100,3 km\./);
  assert.match(campoVerde, /O mais próximo fica a 100,3 km\./);
  assert.match(campoVerde, /Cuiabá \(MT\), a 100,3 km/);
  assert.match(sight('350760', 'breast'), /Distância típica: 50,3 km\.[\s\S]*Campinas \(SP\), a 50,3 km/);
});

test('no destination published beyond a cut reads as being on it, in any municipality and type', () => {
  const places = Object.fromEntries(listing.municipalities.map(place => [place.code, place]));
  for (const type of ['all', 'breast', 'cervix', 'prostate', 'colorectal', 'lung']) {
    const chosen = flowOf(type);
    for (const [code, { destinations = [] }] of Object.entries(chosen.municipalities)) {
      const { shown } = presentDisplacement(code, { chosen, all: chosen, services: nearestServices }, places, undefined);
      for (const [i, { distance_km: published }] of destinations.entries()) for (const cut of [50, 100, 200]) {
        if (published > cut) assert.notEqual(shown.destinations[i].distance, `${cut} km`, `${type} ${code}`);
      }
    }
  }
});

test('the nearest services follow the lists of Onde se tratar in every municipality', () => {
  const radiotherapy = new Set(['1704', '1707', '1712', '1713', '1715']);
  assert.equal(Object.keys(nearestServices.municipalities).length, listing.municipalities.length);
  const withService = new Set(nearestServices.municipalities_with_service);
  for (const uf of new Set(listing.municipalities.map(m => m.uf))) {
    const { municipalities, facilities, period } = JSON.parse(readFileSync(new URL(`../../../public/dados/profiles/${uf}.json`, import.meta.url))).where_to_treat;
    assert.equal(nearestServices.period, period);
    for (const [code, listed] of Object.entries(municipalities)) {
      const nearest = nearestServices.municipalities[code];
      const other = listed.find(({ cnes }) => facilities[cnes].habilitations.some(({ code }) => radiotherapy.has(code)));
      assert.ok(Math.abs(nearest.distance_km - listed[0].distance_km) < 0.051, code);
      assert.ok(Math.abs(nearest.radiotherapy_distance_km - other.distance_km) < 0.051, code);
      assert.equal(withService.has(code), facilities[listed[0].cnes].municipality === code, code);
    }
  }
});

test('regional destinations say they are of the whole region', () => {
  const flow = flowOf('all');
  const [code, { immediate_region: region }] = Object.entries(flow.municipalities).find(([, entry]) => entry.origin === 'immediate_region');
  const { line, body } = flowRow(code, 'all');
  const text = readable(body);
  const notice = `Este dado é de toda a região de ${listing.immediate_regions[region]}.`;
  const first = placeName(flow.immediate_regions[region].destinations[0].municipality);
  assert.ok(line.includes('Dado da região · '));
  assert.match(line, /(\d km distância típica|metade dos casos) · Dado da região · /);
  assert.ok(line.includes(`${first}: `));
  assert.ok(text.includes(notice));
  assert.ok(text.indexOf(notice) < text.indexOf(first), 'the origin comes before the destinations');
  assert.ok(text.indexOf(notice) < text.search(/Distância típica: |Pelo menos metade dos casos/), 'and before the distance');
  assert.ok(text.includes('As distâncias dos destinos são medidas do centro da região, e não do seu município.'));
});

test('a type without data shows "Todos os cânceres", and Dado insuficiente only when that has none either', () => {
  const [all, lung] = [flowOf('all'), flowOf('lung')];
  const codes = Object.keys(all.municipalities);
  const substituted = codes.find(code => lung.municipalities[code].origin === 'insufficient' && all.municipalities[code].origin === 'municipality');
  const { line, body } = flowRow(substituted, 'lung');
  const text = readable(body);
  assert.match(line, / · Todos os cânceres · /, 'said before opening');
  assert.ok(text.includes('Poucos casos neste tipo de câncer (Pulmão). Estes dados são de “Todos os cânceres”.'));
  assert.ok(text.includes(placeName(all.municipalities[substituted].destinations[0].municipality)));
  const none = codes.find(code => all.municipalities[code].origin === 'insufficient');
  for (const cancerType of ['all', 'lung']) {
    const { line, body } = flowRow(none, cancerType);
    const html = body.split('<details')[0];
    assert.match(line, /\? Dado insuficiente$/);
    assert.match(readable(html), /Dado insuficiente\. Poucos casos aqui para mostrar um resultado confiável/);
    assert.doesNotMatch(html, /<li|“Todos os cânceres”/);
    assert.match(body, TFD);
  }
});

test('the published flows follow the origins of the 60 dias and carry whole percentages, never counts', () => {
  const codes = new Set(listing.municipalities.map(m => m.code));
  for (const cancerType of Object.keys(cancerTypeNames)) {
    const flow = flowOf(cancerType);
    const layer = JSON.parse(readFileSync(new URL(`../../../public/dados/map/within_60_days/${cancerType}.json`, import.meta.url)));
    assert.equal(Object.keys(flow.municipalities).length, codes.size);
    const shares = Object.values(flow.immediate_regions);
    for (const { volume_band } of shares) assert.ok(['under_50', 'from_50_to_100', 'from_100_to_300', 'from_300'].includes(volume_band));
    assert.ok(Object.values(flow.municipalities).every(entry => !('volume_band' in entry)), 'the volume is only of regions');
    for (const [code, entry] of Object.entries(flow.municipalities)) {
      assert.equal(entry.origin, layer.municipalities[code].origin);
      if (entry.origin === 'immediate_region') assert.ok(flow.immediate_regions[entry.immediate_region]);
      if (entry.origin === 'municipality') shares.push(entry);
    }
    for (const { destinations, others, typical_distance_km, distance_band } of shares) {
      assert.ok(typical_distance_km >= 0);
      assert.ok(['up_to_50', 'from_50_to_100', 'from_100_to_200', 'over_200'].includes(distance_band));
      for (const destination of destinations) {
        assert.ok(codes.has(destination.municipality));
        assert.ok(Object.keys(destination).every(key => ['municipality', 'percent', 'distance_km', 'on_national_map'].includes(key)));
        assert.ok(destination.distance_km >= 0);
      }
      assert.ok(others === null || ['percent', 'less_than'].includes(Object.keys(others).join()));
      for (const value of [...destinations.map(({ percent }) => percent), ...Object.values(others ?? {})]) {
        assert.ok(Number.isInteger(value) && value >= 0 && value <= 100);
      }
    }
  }
});

test('regional cards show the region name and the exported regional values', () => {
  const { entry, municipality } = example('immediate_region');
  const html = card(municipality, 'all');
  const text = readable(html);
  const notice = `Poucos casos no seu município. Este dado é de toda a região de ${listing.immediate_regions[municipality.immediate_region]}.`;
  const phrase = `${Math.round(entry.value)}% dos casos começaram o tratamento em até 60 dias. A lei garante esse prazo a todos.`;
  assert.ok(text.includes(notice));
  assert.ok(text.indexOf(notice) < text.indexOf(phrase), 'the origin comes before the number');
  assert.ok(html.includes(percent(entry.without_treatment_info)));
});

test('treatment cards show the three years of the value and its margin, prostate included', () => {
  for (const cancerType of ['all', 'prostate']) {
    const { entry, municipality } = example('municipality', cancerType);
    const html = card(municipality, cancerType);
    const { value_years: years } = manifest.indicators.within_60_days[cancerType];
    assert.equal(years[1] - years[0], 2);
    const period = years.join('–');
    assert.match(readable(html), new RegExp(`${Math.round(entry.value)}% dos casos começaram o tratamento em até 60 dias\\.`));
    assert.equal(html.includes('A lei garante esse prazo a todos.'), cancerType === 'all', 'prostate is not compared to the law');
    assert.ok(html.includes(`Casos tratados com quimioterapia ou radioterapia em ${period}.`));
    assert.ok(html.split('Saiba mais')[0].includes(`${percent(entry.without_treatment_info)} dos casos estão sem informação de tratamento.`), 'beside the result');
    assert.ok(html.includes(`Sem informação de tratamento em ${period}: ${percent(entry.without_treatment_info)}`));
    assert.ok(html.includes(`O valor provável está entre ${percent(entry.ci_low)} e ${percent(entry.ci_high)}.`));
    assert.match(html, /A margem considera só a variação do acaso, não os problemas de registro\./);
  }
});

test('"Entenda este número" explains the definition of "Todos os cânceres" only in that selection, with or without data', () => {
  const note = /'Todos os cânceres' não reúne exatamente os mesmos tipos em todos os eixos/;
  const explained = (municipality, cancerType, subject, axis) => readable(row(municipality, cancerType, subject, axis).body.split('Entenda este número')[1]).replace(/&#39;/g, "'");
  for (const origin of ['municipality', 'insufficient']) {
    const { municipality } = example(origin);
    for (const subject of ['within_60_days', 'treatment_flow']) {
      assert.match(explained(municipality, 'all', subject), note, `${origin}, ${subject}`);
      assert.doesNotMatch(explained(municipality, 'breast', subject), note, `${origin}, ${subject}`);
    }
    assert.doesNotMatch(page(municipality), /muda entre os Eixos/);
  }
  for (const [subject, ownType] of [['mammography', 'breast'], ['cytopathology', 'cervix']]) {
    const { municipality } = example('municipality', 'all', undefined, subject);
    assert.match(explained(municipality, 'all', subject, 'deteccao'), note, subject);
    assert.doesNotMatch(explained(municipality, ownType, subject, 'deteccao'), note, subject);
  }
});

test('insufficient cards retain the action and show state trend only as context', () => {
  const { municipality } = example('insufficient');
  const html = card(municipality, 'all');
  assert.match(readable(html), /Dado insuficiente\. Poucos casos aqui para mostrar um resultado confiável/);
  assert.match(html, /Tendência no seu estado/);
  assert.match(html, /Conheça seus direitos/);
  assert.doesNotMatch(html, /<meter|<svg|Ver a evolução|valor provável/);
  assert.equal(row(municipality, 'all', 'within_60_days').line, 'Tratamento em até 60 dias Dado insuficiente');
});

test('an exam row without data says so closed, and open keeps the state trend and the Ação', () => {
  // Every municipality has a published value of Papanicolau, its own or of the region.
  const { municipality } = example('insufficient', 'all', undefined, 'mammography');
  const { line, body } = row(municipality, 'all', 'mammography', 'deteccao');
  assert.equal(line, 'Mamografia, 50 a 69 anos Dado insuficiente');
  assert.match(readable(body), /Dado insuficiente\. Poucos exames aqui e na região para calcular o indicador\. Isso é comum em municípios pequenos\./);
  assert.match(body, /Tendência no seu estado: /);
  assert.match(body, /Converse na UBS/);
  assert.doesNotMatch(body, /<meter|<svg|Ver a evolução/);
});

test('the exam rows of regional data name the region before the number', () => {
  for (const indicator of ['mammography', 'cytopathology']) {
    const { municipality, entry } = example('immediate_region', 'all', undefined, indicator);
    const { line, body } = row(municipality, 'all', indicator, 'deteccao');
    assert.match(line, /anos (menos de |quase )?\d+(,\d)?% Dado da região · /);
    const text = readable(body);
    const notice = `Poucos exames no seu município. Este dado é de toda a região de ${listing.immediate_regions[municipality.immediate_region]}.`;
    assert.ok(text.includes(notice));
    assert.ok(text.indexOf(notice) < text.indexOf('Foram feit'), `${indicator}: ${entry.value}`);
  }
});

test('Detecção precoce has a row for each type without an Indicador, with the reason once', () => {
  const municipality = listing.municipalities.find(m => m.code === '260600');
  const axis = page(municipality).split('id="deteccao"')[1].split('id="prevencao"')[0];
  const subjects = html => [...html.matchAll(/data-profile-row="([^"]+)"/g)].map(match => match[1]);
  const REASON = /não há rastreamento organizado com indicador aberto/g;
  const type = cancerType => ofType(municipality, 'deteccao', cancerType).split('data-cancer-type=')[0].split('class="axis-notice"')[0];
  assert.equal(axis.split('Informação geral. A equipe de saúde orienta o cuidado indicado para você.').length, 2, 'the notice appears once');
  assert.deepEqual(subjects(type('all')), ['mammography', 'cytopathology', 'guidance-prostate', 'guidance-lung', 'guidance-colorectal']);
  assert.equal(type('all').match(REASON).length, 1);
  assert.equal((type('all').match(/<details class="subject-row"[^>]* open/g) ?? []).length, 1);
  const labels = { prostate: 'Próstata', lung: 'Pulmão', colorectal: 'Colorretal' };
  for (const [cancerType, label] of Object.entries(labels)) {
    const subject = `guidance-${cancerType}`;
    assert.equal(row(municipality, 'all', subject, 'deteccao').line, `${label} Sem indicador Veja a orientação`);
    assert.deepEqual(subjects(type(cancerType)), [subject]);
    const own = row(municipality, cancerType, subject, 'deteccao').body;
    assert.equal(own.match(REASON).length, 1);
    assert.match(own, /<h4>Conheça os sinais/);
    assert.match(own, /Saiba mais/);
    assert.match(type(cancerType), /<details class="subject-row"[^>]* open/);
    assert.doesNotMatch(own, /precisam de avaliação|FIT\) pesquisa|Pessoas que procuram/, 'the details wait for the editorial review');
  }
});

test('the band C and prostate caveats are in sight before the Ação, and prostate has no status bar', () => {
  const { municipality } = example('municipality', 'all', 'C');
  const sight = body => body.split('Conheça seus direitos')[0];
  assert.match(sight(row(municipality, 'all', 'within_60_days').body), /Muitos casos estão sem informação/);
  const prostate = sight(row(municipality, 'prostate', 'within_60_days').body);
  assert.match(prostate, /vigilância ativa/);
  assert.doesNotMatch(prostate, /<meter|Situação:/);
});

test('methodology documents all nine steps and links from the cards resolve', () => {
  const html = readFileSync(new URL('../../../dist/metodologia/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="60-dias"/);
  const treatment = html.split('id="60-dias"')[1].split('</section>')[0];
  assert.equal((treatment.match(/<h3/g) ?? []).length, 9);
  assert.match(html, /id="onde-se-tratar"/);
  const flow = readable(html.split('id="onde-comecam-o-tratamento"')[1].split('</section>')[0]);
  for (const term of ['MUN_RESID', 'MUN_TRATAM', '10 casos ou mais', '2022–2024', 'mediana', 'linha reta', 'menos de 50 casos por ano', 'não é a demanda por um serviço', 'Portaria de Consolidação SAES/MS 1/2022', 'Por que não medimos o abandono do tratamento', 'falta de registro']) assert.ok(flow.includes(term), term);
  for (const term of ['CMPT_INI', 'CMPT_FIM', 'haversine', 'CADGERBR', '27 UFs', 'SP 40–300']) assert.ok(html.includes(term));
  const manifest = JSON.parse(readFileSync(new URL('../../../public/dados/manifest.json', import.meta.url)));
  for (const term of ['quasi-Poisson', 'TRATAMENTO', 'Região imediata', 'TabNet', manifest.pipeline_version]) assert.ok(html.includes(term));
});

test('the Papanicolau row always explains the frozen series and retains the approved action', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  const html = row(municipality, 'all', 'cytopathology', 'deteccao').body;
  assert.match(html.split('<details')[0], /Série encerrada em 2025 pela mudança no rastreamento\./, 'in sight');
  assert.match(html.split('<details')[0], /Menos Papanicolaus não quer dizer menos cuidado/, 'in sight');
  assert.match(html, /Confira na UBS se seu exame está em dia/);
  assert.match(html, /disponibilidade do teste de HPV ou do Papanicolau/);
  const action = html.split('aria-label="Ação"')[1];
  assert.match(action, /A partir de 2025 o SUS está trocando o Papanicolau pelo teste de DNA-HPV/);
  assert.match(html, /\/metodologia\/#citopatologico/);
  assert.doesNotMatch(html, /após dois exames normais anuais consecutivos/);
  const methodology = readFileSync(new URL('../../../dist/metodologia/index.html', import.meta.url), 'utf8');
  assert.match(methodology, /id="citopatologico"/);
});

test('the public site says Papanicolau, and only the methodology explains the official name, once', () => {
  const dist = new URL('../../../dist/', import.meta.url);
  const files = readdirSync(dist, { recursive: true }).filter(file => /\.(html|js|svg|xml|txt|webmanifest)$/.test(file) && !file.startsWith('dados/'));
  assert.ok(files.some(file => file.endsWith('.js')) && files.length > listing.municipalities.length, 'pages and scripts are both read');
  // The accent tells the text from the address, `#citopatologico`; the whole file covers titles and aria labels too.
  const naming = files.flatMap(file => (readFileSync(new URL(file, dist), 'utf8').match(/citopatológic|citopatol&/gi) ?? []).map(() => file));
  assert.deepEqual(naming, ['metodologia/index.html']);
  const methodology = readFileSync(new URL('metodologia/index.html', dist), 'utf8');
  const section = methodology.split('id="citopatologico"')[1].split('</section>')[0];
  assert.match(section, /<h2[^>]*><span[^>]*>05<\/span> Papanicolau<\/h2>/);
  assert.match(section, /Papanicolau é o nome mais conhecido do exame citopatológico do colo do útero/);
  assert.match(methodology, /<a href="#citopatologico"[^>]*>Papanicolau<\/a>/);
});

test('published cytopathology covers the mesh in both cancer selections and renders the frozen ratio series', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  const profile = JSON.parse(readFileSync(new URL('../../../public/dados/profiles/PE.json', import.meta.url)));
  const data = profile.indicators.cytopathology.all;
  const entry = data.municipalities[municipality.code];
  const html = row(municipality, 'all', 'cytopathology', 'deteccao').body;
  assert.ok(readable(html).includes(`Foram feitos ${Math.round(entry.value * 100)}% dos exames esperados.`));
  assert.match(html, /Referência: 100% dos exames esperados — meta\./);
  assert.match(html, /um terço das mulheres de 25–64 anos/);
  assert.match(html, /<meter[^>]+max="1"/);
  assert.match(html, /Período dos dados: 2016–2025/);
  assert.match(html, /Último ano consolidado: 2025/);
  for (const point of data.series[entry.series_id]) {
    assert.ok(point.year >= 2016 && point.year <= 2025);
    assert.ok(html.includes(`<th scope="row">${point.year}</th>`));
  }
  const all = JSON.parse(readFileSync(new URL('../../../public/dados/map/cytopathology/all.json', import.meta.url)));
  const cervix = JSON.parse(readFileSync(new URL('../../../public/dados/map/cytopathology/cervix.json', import.meta.url)));
  assert.equal(Object.keys(all.municipalities).length, listing.municipalities.length);
  assert.deepEqual(all.municipalities, cervix.municipalities);
  assert.equal(all.municipalities[municipality.code].value, entry.value);
  assert.equal(manifest.indicators.cytopathology.all.last_year, 2025);
});

test('mortality rows say the rate and the Tendência, with the approved action and no Situação or count of deaths', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  for (const cancerType of Object.keys(cancerTypeNames)) {
    const { line, body, sight } = panoramaRow(municipality, cancerType, 'mortality');
    assert.match(line, /^Mortalidade [\d,]+ por 100 mil (Melhorando|Piorando|Estável|Sem direção clara)$/);
    assert.match(sight, /Taxa de mortalidade padronizada por idade: [\d,]+ por 100 mil\./);
    assert.match(sight, /Tendência do Brasil, apenas como contexto: /);
    assert.match(sight, /Veja os caminhos de prevenção e cuidado\./);
    assert.match(sight, /Este dado descreve o território e não determina seu risco individual/);
    for (const axis of ['prevencao', 'deteccao', 'acesso']) assert.ok(body.split('<details')[0].includes(`href="#${axis}"`), 'the links are in sight');
    assert.doesNotMatch(readable(body), /Situação|vigilância ativa|óbitos/);
    assert.doesNotMatch(body, /<meter/);
    assert.match(body, /\/metodologia\/#mortalidade/);
  }
  assert.match(readable(panoramaRow(municipality, 'breast', 'mortality').body), /Meta nacional: redução de 10% \(−10%\).*30–69 anos/);
  const cervix = panoramaRow(municipality, 'cervix', 'mortality');
  assert.match(readable(cervix.body), /Meta nacional: redução de 20% \(−20%\).*30–69 anos/);
  assert.match(cervix.sight, /Estimativa ajustada para registros sem localização definida; pode diferir do INCA\./);
});

test('a C55 adjustment that cannot be calculated is in sight in the row, with or without a rate', () => {
  const municipality = code => listing.municipalities.find(m => m.code === code);
  const regional = panoramaRow(municipality('160040'), 'cervix', 'mortality');
  assert.equal(regional.line, 'Mortalidade 11,09 por 100 mil Dado da região · Ajuste não calculável');
  const none = panoramaRow(municipality('412800'), 'cervix', 'mortality');
  assert.equal(none.line, 'Mortalidade Ajuste não calculável');
  for (const { sight, body } of [regional, none]) {
    assert.match(sight, /Ajuste não calculável: faltam registros para estimar a redistribuição do C55\./);
    assert.match(sight, /A Tendência não foi calculada/);
    assert.match(sight, /Estimativa ajustada para registros sem localização definida/);
    assert.match(sight, /Veja os caminhos de prevenção e cuidado/);
    assert.doesNotMatch(readable(body), /Dado insuficiente/);
  }
  // São Paulo has the adjustment and still has a Tendência.
  const paulo = panoramaRow(municipality('355030'), 'cervix', 'mortality');
  assert.match(paulo.line, /Sem direção clara$/);
  assert.match(paulo.sight, /Ajuste não calculável: faltam registros/);
  assert.doesNotMatch(paulo.sight, /A Tendência não foi calculada/);
});

test('the mortality row without data names Dado insuficiente and keeps the national context and the action', () => {
  const { municipality } = example('insufficient', 'all', undefined, 'mortality');
  const { line, body, sight } = panoramaRow(municipality, 'all', 'mortality');
  assert.equal(line, 'Mortalidade Dado insuficiente');
  assert.match(sight, /Dado insuficiente\. Poucos óbitos aqui e na região/);
  assert.match(sight, /Tendência do Brasil, apenas como contexto/);
  assert.match(sight, /Veja os caminhos de prevenção e cuidado/);
  assert.doesNotMatch(body, /Ver a evolução|<svg/);
});

test('published mortality rows render the standardized series', {
  skip: !manifest.indicators.mortality && 'Initial SIM publication is pending Atlas validation.',
}, () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  const profile = JSON.parse(readFileSync(new URL('../../../public/dados/profiles/PE.json', import.meta.url)));
  for (const cancerType of Object.keys(cancerTypeNames)) {
    const data = profile.indicators.mortality[cancerType];
    const entry = data.municipalities[municipality.code];
    const { body } = panoramaRow(municipality, cancerType, 'mortality');
    const explanation = body.split('Entenda este número')[1];
    const people = { breast: 'mulheres', cervix: 'mulheres', prostate: 'homens' }[cancerType] ?? 'pessoas';
    assert.ok(explanation.includes(`A taxa é o número de mortes por ano a cada 100 mil ${people}, calculado como se todos os lugares tivessem a mesma proporção de jovens e idosos.`), cancerType);
    if (data.series[entry.series_id]) {
      assert.match(body, new RegExp(`data-series-end[^>]*>${data.period.last_year}</text>`));
      const positions = [...body.matchAll(/<circle cx="([\d.]+)"/g)].map(match => Number(match[1]));
      assert.ok(positions.length > 0);
      // The time axis is drawn from 42 to 542.
      assert.ok(positions.every(x => x >= 42 && x <= 542), `${cancerType}: point outside the time axis`);
    }
    for (const point of data.series[entry.series_id] ?? []) {
      assert.ok(body.includes(`<th scope="row">${point.year}</th>`));
      if (point.value === null) {
        assert.match(body, /Ajuste não calculável/);
        continue;
      }
      const value = point.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      assert.ok(body.includes(`${value} por 100 mil`));
    }
    const layer = JSON.parse(readFileSync(new URL(`../../../public/dados/map/mortality/${cancerType}.json`, import.meta.url)));
    assert.equal(layer.has_status, false);
    assert.equal(layer.reference, null);
    assert.deepEqual(layer.municipalities[municipality.code].trend, entry.trend);
  }
});

test('estimated cases say they are of the UF even closed, and open add the capital, for every cancer type', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  for (const cancerType of Object.keys(cancerTypeNames)) {
    const { line, body, sight } = panoramaRow(municipality, cancerType, 'estimated_cases');
    assert.match(line, /^Casos novos estimados [\d.]+ por ano Na sua UF \(PE\)$/);
    assert.match(sight, /Na sua UF \(PE\): [\d.]+ casos por ano/);
    assert.match(sight, /Na capital do seu estado \(Recife\): [\d.]+ casos por ano/);
    assert.match(sight, /2026–2028/);
    assert.match(sight, /Explore as orientações de prevenção e detecção precoce/);
    assert.match(sight, /A estimativa do estado não prevê quem terá câncer/);
    assert.match(body, /href="#prevencao".*href="#deteccao"/s);
    assert.match(body, /INCA — Causas e prevenção.*INCA — Orientações por tipo de câncer/s);
    assert.match(readable(body), /não representa uma estimativa para este município/);
    assert.doesNotMatch(body, /<meter|<svg|Referência:|Tendência:|Situação:|Ver a evolução/);
    assert.match(body, /\/metodologia\/#casos-estimados/);
  }
  const all = panoramaRow(municipality, 'all', 'estimated_cases');
  assert.match(all.line, /19\.790/);
  assert.match(all.sight, /4\.400/);
  assert.match(all.sight, /exceto pele não melanoma/);
  const df = panoramaRow(listing.municipalities.find(m => m.uf === 'DF'), 'all', 'estimated_cases');
  assert.match(df.sight, /Brasília: os números são os do Distrito Federal/);
});

test('both rows of Panorama explain the definition of "Todos os cânceres" only in that selection', () => {
  const municipality = listing.municipalities.find(m => m.code === '261160');
  for (const subject of ['mortality', 'estimated_cases']) {
    const explained = cancerType => readable(panoramaRow(municipality, cancerType, subject).body.split('Entenda este número')[1]);
    assert.match(explained('all'), /não reúne exatamente os mesmos tipos em todos os eixos/, subject);
    assert.doesNotMatch(explained('breast'), /não reúne exatamente os mesmos tipos/, subject);
  }
});

test('Panorama opens the mortality of each type and says the notice of the Ações once', () => {
  const axis = page(listing.municipalities.find(m => m.code === '261160')).split('id="panorama"')[1];
  assert.equal(axis.split('Informação geral. A equipe de saúde orienta o cuidado indicado para você.').length, 2);
  assert.deepEqual([...axis.matchAll(/<details class="subject-row" data-profile-row="([^"]+)"[^>]* open/g)].map(match => match[1]), Array(6).fill('mortality'));
});

test('smoking shows the state capital for capital and inland municipalities, only for all and lung', () => {
  for (const code of ['261160', '260410', '530010']) {
    const municipality = listing.municipalities.find(m => m.code === code);
    const profile = JSON.parse(readFileSync(new URL(`../../../public/dados/profiles/${municipality.uf}.json`, import.meta.url)));
    const rows = Object.keys(cancerTypeNames).map(type => [type, prevention(municipality, type).rows.smoking]).filter(([, row]) => row);
    assert.deepEqual(rows.map(([type]) => type), ['all', 'lung']);
    const data = profile.indicators.smoking.all;
    for (const [, { line, body }] of rows) {
      assert.ok(line.startsWith(`Fumantes na capital do estado ${percent(data.value)} ${data.capital_name} · ${data.status === 'reached' ? 'Atingiu a meta' : 'Acima da meta'} · `), line);
      const [sight] = body.split('<details');
      assert.ok(readable(sight).includes(`Na capital do seu estado: ${data.capital_name}.`));
      assert.match(sight, /Este dado da capital não estima o percentual de fumantes do seu município/);
      assert.ok(sight.includes(percent(data.value)));
      assert.match(sight, /5,9% — meta do Brasil para 2030/);
      assert.match(sight, /Quer parar de fumar\? Procure apoio/);
      assert.match(sight, /Pergunte na UBS onde encontrar atendimento para parar de fumar/);
      assert.match(body, /\/metodologia\/#tabagismo/);
      assert.match(body, /IC 95%/);
      assert.match(body, /Não há coleta em 2022/);
      assert.doesNotMatch(body, /pontos percentuais|annual_percent_change/);
      for (const point of data.series) assert.ok(body.includes(`<th scope="row">${point.year}</th>`));
    }
  }
  const index = readFileSync(new URL('../../../dist/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(index, /<option value="smoking"/);
});

test('Prevenção has a row for each subject of the cancer type, with the guidance open only for a type of its own', () => {
  const municipality = listing.municipalities.find(m => m.code === '260600');
  const expected = {
    all: [['hpv', 'smoking', 'guidance-breast', 'guidance-prostate', 'guidance-colorectal'], ['hpv']],
    cervix: [['hpv'], ['hpv']], lung: [['smoking'], ['smoking']],
    breast: [['guidance-breast'], ['guidance-breast']], prostate: [['guidance-prostate'], ['guidance-prostate']], colorectal: [['guidance-colorectal'], ['guidance-colorectal']],
  };
  for (const [cancerType, [subjects, open]] of Object.entries(expected)) {
    const shown = prevention(municipality, cancerType);
    assert.deepEqual([Object.keys(shown.rows), shown.open], [subjects, open], cancerType);
    assert.equal(shown.html.split('indicador com dado aberto').length - 1, subjects.some(subject => subject.startsWith('guidance')) ? 1 : 0, 'the reason is said once');
  }
  const { line, body } = prevention(municipality, 'all').rows['guidance-prostate'];
  assert.equal(line, 'Próstata Sem indicador Veja a orientação');
  assert.match(body, /Conheça os fatores de risco do câncer de próstata\./);
  const axis = page(municipality).split('id="prevencao"')[1].split('id="panorama"')[0];
  assert.equal(axis.split('Informação geral. A equipe de saúde orienta o cuidado indicado para você.').length, 2, 'the notice appears once');
});

test('the row of the HPV keeps the detail by sex, the single dose and the notes of the Censo 2022', () => {
  const profile = JSON.parse(readFileSync(new URL('../../../public/dados/profiles/PE.json', import.meta.url)));
  const { by_sex: { F, M } } = profile.indicators.hpv.all.municipalities['260600'];
  const { body } = prevention(listing.municipalities.find(m => m.code === '260600'), 'cervix').rows.hpv;
  const [sight, , evolution, explanation] = body.split('<details');
  assert.match(readable(sight), /Referência: 90% — meta para 2030/);
  assert.match(sight, /Confira sua vacinação contra o HPV/);
  assert.match(evolution, />Ver a evolução</);
  assert.match(readable(evolution), new RegExp(`meninas ${Math.round(F.value)}% \\(.+\\); meninos ${Math.round(M.value)}% \\(`));
  assert.match(evolution, /2024: dose única/);
  assert.match(evolution, /mudança para dose única em 2024/);
  assert.match(evolution, /<th scope="col">Meninas<\/th><th scope="col">Meninos<\/th>/);
  assert.match(explanation, />Entenda este número</);
  assert.match(explanation, /população do Censo 2022 como referência fixa/);
  // Boa Esperança do Norte was created after the Censo: its number is of the region, and the reason stays in sight.
  const created = prevention(listing.municipalities.find(m => m.code === '510183'), 'all').rows.hpv;
  assert.match(created.line, / Dado da região · /);
  assert.match(created.body.split('<details')[0], /Município criado após o Censo 2022; usamos a população de toda a região\./);
});

test('the rows of Prevenção explain "Todos os cânceres" only in that selection', () => {
  const municipality = listing.municipalities.find(m => m.code === '260600');
  for (const [subject, own] of [['hpv', 'cervix'], ['smoking', 'lung']]) {
    const explanation = cancerType => prevention(municipality, cancerType).rows[subject].body.split('Entenda este número')[1];
    assert.match(explanation('all'), /Cada eixo usa os registros adequados ao seu indicador/, subject);
    assert.doesNotMatch(explanation(own), /Cada eixo usa os registros/, subject);
  }
});
