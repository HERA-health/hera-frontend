// Run from hera-frontend with the command in src/screens/landing/map/SOURCES.md.
const fs = require('node:fs/promises');
const path = require('node:path');
const mapshaper = require(require.resolve('mapshaper', { paths: process.env.PATH.split(path.delimiter) }));

const output = path.join(__dirname, '../src/screens/landing/map/atlas.json');
const naturalEarth = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';
function administrativeUnits(level) {
  const url = new URL('https://api-features.ign.es/collections/administrativeunit/items');
  url.search = new URLSearchParams({
    f: 'json',
    nationallevel: 'https://inspire.ec.europa.eu/codelist/AdministrativeHierarchyLevel/' + level,
    limit: '100',
  });
  return getFeatures(url);
}

// Short cartographic names and label anchors in the interior of each territory.
// Zoom thresholds give smaller areas room for their labels before they appear.
const regionalLabels = [
  ['01', 'Andalucía', 37.47, -4.59, 4.7],
  ['02', 'Aragón', 41.45, -0.75, 4.7],
  ['03', 'Asturias', 43.31, -5.98, 5.1],
  ['04', 'Illes Balears', 39.62, 2.98, 5.2],
  ['05', 'Canarias', 28.0, -15.58, 4.7],
  ['06', 'Cantabria', 43.2, -4.01, 5.7],
  ['07', 'Castilla y León', 41.78, -4.82, 4.7],
  ['08', 'Castilla-La Mancha', 39.44, -2.72, 4.7],
  ['09', 'Cataluña', 41.82, 1.53, 4.7],
  ['10', 'Comunitat Valenciana', 39.34, -0.72, 5.1],
  ['11', 'Extremadura', 39.1, -6.16, 4.7],
  ['12', 'Galicia', 42.85, -7.94, 4.7],
  ['13', 'Comunidad de Madrid', 40.55, -3.79, 5.5],
  ['14', 'Región de Murcia', 38.05, -1.55, 5.4],
  ['15', 'Navarra', 42.52, -1.65, 5.6],
  ['16', 'País Vasco', 43.04, -2.69, 5.5],
  ['17', 'La Rioja', 42.24, -2.55, 6.8],
  ['18', 'Ceuta', 35.88, -5.34, 6.9],
  ['19', 'Melilla', 35.28, -2.95, 6.9],
];

const seaLabels = [
  ['Océano Pacífico', 4, -132, 0],
  ['Océano Atlántico', 2, -32, 0],
  ['Océano Índico', -19, 76, 0],
  ['Océano Atlántico', 38, -13.1, 4.2],
  ['Mar Cantábrico', 44.35, -4.6, 4.6],
  ['Mar Mediterráneo', 38.7, 5.4, 4.4],
];

async function getFeatures(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error(`Reading ${url}: HTTP ${response.status}`);
  const data = await response.json();
  if (data.type !== 'FeatureCollection' || !data.features.length ||
      data.numberMatched > data.features.length) {
    throw new Error(`Incomplete feature collection at ${url}`);
  }
  return data.features;
}

function geometries(file) {
  const parsed = JSON.parse(file);
  return parsed.type === 'GeometryCollection' ? parsed.geometries : parsed.features.map(item => item.geometry);
}

function coordinates(file, singleType) {
  return geometries(file).filter(Boolean).flatMap(geometry => {
    if (geometry.type === singleType) return [geometry.coordinates];
    if (geometry.type === 'Multi' + singleType) return geometry.coordinates;
    throw new Error(`Unexpected ${geometry.type} in ${singleType} layer`);
  });
}

// All generated coordinates are rounded to at most three decimal places.
// Store each line as successive integer offsets in thousandths of a degree.
function packLine(line) {
  let x = 0, y = 0;
  const offsets = [];
  for (const [longitude, latitude] of line) {
    const nextX = Math.round(longitude * 1000), nextY = Math.round(latitude * 1000);
    if (nextX / 1000 !== longitude || nextY / 1000 !== latitude) throw new Error('Unexpected atlas precision');
    offsets.push(nextX - x, nextY - y);
    x = nextX;
    y = nextY;
  }
  return offsets;
}

function packPolygons(polygons) {
  return polygons.map(polygon => polygon.map(packLine));
}

async function simplify(features, toleranceMeters, { dissolve = false, precision = 0.005 } = {}) {
  // Mapshaper simplifies shared arcs once. Adjacent polygons keep the same border.
  const command = `-i data.json -simplify dp interval=${toleranceMeters} keep-shapes -o layer.json format=geojson precision=${precision}`;
  return mapshaper.applyCommands(dissolve ? command + ` -dissolve -o union.json format=geojson precision=${precision}` : command, {
    'data.json': { type: 'FeatureCollection', features },
  });
}

function label(kind, name, lat, lng, minZoom, maxZoom) {
  if (!name || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new Error(`Invalid ${kind} label for ${name}`);
  }
  return { name, lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)), kind, minZoom, maxZoom };
}

async function provincialDetail(units) {
  // IGN also returns the two autonomous cities and territories outside any province.
  const provinces = units.filter(unit => {
    const code = Number(unit.properties.nationalcode.slice(4, 6));
    return code >= 1 && code <= 50;
  }).map(unit => ({
    ...unit,
    properties: {
      name: unit.properties.nameunit,
      region: unit.properties.nationalcode.slice(2, 4),
      code: unit.properties.nationalcode.slice(4, 6),
    },
  }));
  if (provinces.length !== 50 || new Set(provinces.map(p => p.properties.code)).size !== 50) {
    throw new Error('Expected the 50 Spanish provinces');
  }
  const result = await mapshaper.applyCommands(
    '-i provinces.json -simplify dp interval=350 keep-shapes ' +
    '-points inner + name=anchors -o anchors.json format=geojson ' +
    '-lines target=provinces where="!!A && !!B && A.region === B.region" ' +
    '-o boundaries.json format=geojson precision=0.001',
    { 'provinces.json': { type: 'FeatureCollection', features: provinces } },
  );
  const anchors = JSON.parse(result['anchors.json']).features;
  const labels = anchors.filter(({properties}) =>
    provinces.some(p => p.properties.region === properties.region && p.properties.code !== properties.code)
  ).map(({ properties, geometry }) =>
    label('province', properties.name, geometry.coordinates[1], geometry.coordinates[0], 4, 12));
  return { lines: coordinates(result['boundaries.json'], 'LineString'), labels };
}

async function build() {
  const [countries, settlements, lakes, rivers, units, provinceUnits] = await Promise.all([
    getFeatures(naturalEarth + 'ne_50m_admin_0_countries.geojson'),
    getFeatures(naturalEarth + 'ne_10m_populated_places.geojson'),
    getFeatures(naturalEarth + 'ne_50m_lakes.geojson'),
    getFeatures(naturalEarth + 'ne_50m_rivers_lake_centerlines.geojson'),
    administrativeUnits('2ndOrder'), administrativeUnits('3rdOrder'),
  ]);
  const officialUnits = new Map(units.map(unit => [unit.properties.nationalcode, unit]));
  const regions = regionalLabels.map(([code]) => {
    const region = officialUnits.get('34' + code + '0000000');
    if (!region) throw new Error(`Missing IGN administrative unit ${code}`);
    return region;
  });
  const foreignCountries = countries.filter(country => country.properties.ADM0_A3 !== 'ESP');
  const [land, communities, water, streams, provinces] = await Promise.all([
    simplify(foreignCountries, 3000), simplify(regions, 650, { dissolve: true, precision: 0.001 }),
    simplify(lakes.filter(feature => feature.properties.scalerank <= 3), 6500),
    simplify(rivers.filter(feature => feature.properties.scalerank <= 4), 6500),
    provincialDetail(provinceUnits),
  ]);
  const regionLabels = regionalLabels.map(([, name, lat, lng, min]) => label('region', name, lat, lng, min, 12));
  const countryLabels = countries
    .sort((a, b) => a.properties.LABELRANK - b.properties.LABELRANK)
    .map(({ properties: p }) => label('country', p.NAME_ES || p.NAME, p.LABEL_Y, p.LABEL_X,
      Math.max(0, p.MIN_LABEL - 1), p.ADM0_A3 === 'ESP' ? 5.4 : 8));
  const cityLabels = settlements
    .filter(({ properties: p }) => p.ADM0CAP || p.POP_MAX >= 500000 || ['ESP', 'PRT', 'AND'].includes(p.ADM0_A3))
    .sort((a, b) => b.properties.POP_MAX - a.properties.POP_MAX)
    .map(({ properties: p, geometry }) => label('city', p.NAME_ES || p.NAME,
      geometry.coordinates[1], geometry.coordinates[0], Math.max(4.7, p.MIN_ZOOM || 6), 13));
  const atlas = {
    land: packPolygons([...coordinates(land['layer.json'], 'Polygon'), ...coordinates(communities['union.json'], 'Polygon')]),
    regions: packPolygons(coordinates(communities['layer.json'], 'Polygon')),
    provinces: provinces.lines.map(packLine),
    water: packPolygons(coordinates(water['layer.json'], 'Polygon')),
    rivers: coordinates(streams['layer.json'], 'LineString').map(packLine),
    labels: [...regionLabels, ...provinces.labels, ...countryLabels, ...seaLabels.map(([name, lat, lng, min]) => label('sea', name, lat, lng, min, 8)), ...cityLabels],
  };
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify(atlas) + '\n', 'utf8');
}

build().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
