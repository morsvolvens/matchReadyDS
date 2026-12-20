import { describe, expect, it } from 'vitest';
import { REQUIRE_HOME_ADDRESS } from '@/config/brand';
import { isProfileComplete } from './profile';

const referee = {
  firstName: 'A',
  lastName: 'B',
  email: 'a@b.com',
  phone: '1',
  homeStreet: '',
  homeCity: '',
  homeRegion: '',
  homePostalCode: '',
  homeAddress: '',
  birthday: '1990-01-01',
  refereeingSince: '2018',
  jerseySize: 'M',
  shortsSize: 'M',
  roles: ['official' as const],
};

describe('home address requirement', () => {
  it('follows REQUIRE_HOME_ADDRESS for a referee with no address', () => {
    expect(isProfileComplete(referee)).toBe(!REQUIRE_HOME_ADDRESS);
  });

  it('accepts a referee with a full address either way', () => {
    expect(
      isProfileComplete({
        ...referee,
        homeStreet: '1 Main St',
        homeCity: 'Mobile',
        homeRegion: 'AL',
        homePostalCode: '36602',
      }),
    ).toBe(true);
  });
});
