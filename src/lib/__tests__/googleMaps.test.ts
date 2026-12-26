import { googleMapsSearchUrl } from '../share';

describe('googleMapsSearchUrl', () => {
  it('scopes the search to Singapore and encodes it', () => {
    expect(googleMapsSearchUrl(' board game cafe ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=board%20game%20cafe%20Singapore',
    );
  });
  it('does not add Singapore twice', () => {
    expect(googleMapsSearchUrl('Cafes in singapore')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Cafes%20in%20singapore',
    );
  });
});
