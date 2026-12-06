import { consultationBounds, nearestLongitude } from '../mapCoordinates';
import type { ConsultationPoint } from '../../../../services/consultationMapService';

function point(latitude: number, longitude: number): ConsultationPoint {
  return { latitude, longitude, profileRef: 'consulta', name: 'Profesional', profession: '', city: 'Ciudad', country: 'País' };
}

describe('consultation map framing', () => {
  it('frames all locations on either side of Greenwich', () => {
    expect(consultationBounds([point(41, 2), point(37, -6)])).toEqual([[37, -6], [41, 2]]);
  });

  it('preserves point bounds for a single or shared locality', () => {
    const location = point(19, -99);
    expect(consultationBounds([location])).toEqual([[19, -99], [19, -99]]);
    expect(consultationBounds([location, location])).toEqual([[19, -99], [19, -99]]);
  });

  it('takes the short arc across the date line and keeps markers on the visible copy', () => {
    expect(consultationBounds([point(-17, 179), point(-15, -177)])).toEqual([[-17, -181], [-15, -177]]);
    expect(nearestLongitude(179, -179)).toBe(-181);
    expect(nearestLongitude(-177, 179)).toBe(183);
  });
});
