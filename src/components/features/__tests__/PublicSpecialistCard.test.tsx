jest.mock('../../../hooks/useProfileOptions', () => ({useProfileOptions: jest.fn(() => ({options: null}))}));
import { useProfileOptions } from '../../../hooks/useProfileOptions';
import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PublicSpecialistCard } from '../PublicSpecialistCard';
import { DirectorySpecialistCard } from '../DirectorySpecialistCard';
import { useTheme } from '../../../contexts/ThemeContext';
import { lightTheme } from '../../../constants/theme';
import type { PublicSpecialistDirectoryCard } from '../../../services/specialistsService';

jest.mock('../../../contexts/ThemeContext', () => ({
  useTheme: jest.fn(),
}));

const mockedUseTheme = jest.mocked(useTheme);
const directorySpecialist: PublicSpecialistDirectoryCard = {
  id: 'directory-specialist', name: 'Elena Martín', avatar: 'https://example.com/elena.jpg',
  specialization: 'Psicología sanitaria', professionalType: 'PSYCHOLOGIST_HEALTH',
  professionalTypeLabel: 'Psicóloga sanitaria', pricePerSession: 70,
  offersOnline: true, offersInPerson: true, yearsInPractice: 8, gradientId: null,
  rating: 4.8, reviewCount: 12, collegiateNumber: 'M-123',
  specialties: ['anxiety', 'depression', 'trauma', 'sleep'], languages: ['Español', 'Inglés'],
  officeCity: 'Madrid', descriptionExcerpt: 'Te acompaño a comprender tus emociones.',
};

describe('PublicSpecialistCard', () => {
  const originalPlatform = Platform.OS;

  it('adds a separate favorite control and labels a selected session without a misleading starting price', () => {
    const onPress = jest.fn();
    const onFavorite = jest.fn();
    const specialist = { ...directorySpecialist, publicOptions: [
      { specialistId: 'directory-specialist', optionId: 'selected', priceCents: 7000, modality: 'VIDEO_CALL', durationMinutes: 60 },
      { specialistId: 'directory-specialist', optionId: 'higher', priceCents: 8000, modality: 'IN_PERSON', durationMinutes: 60 },
    ], matchedOptionId: 'selected' };
    const view = render(<DirectorySpecialistCard specialist={specialist} onPress={onPress} priceIsSelection
      favorite={{ selected: false, busy: false, disabled: false, onPress: onFavorite }} />);
    fireEvent.press(screen.getByLabelText('Guardar a Elena Martín en favoritos'));
    expect(onFavorite).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.queryByText('Desde')).toBeNull();
    view.rerender(<DirectorySpecialistCard specialist={specialist} onPress={onPress} />);
    expect(screen.getByText('Desde')).toBeTruthy();
    expect(screen.queryByLabelText(/favoritos/)).toBeNull();
  });

  it('discloses the external contribution, including profiles with only external scores', () => {
    const specialist = { ...directorySpecialist, combinedReviews: { rating: 4.9, reviewCount: 29 } };
    const view = render(<DirectorySpecialistCard specialist={specialist} onPress={jest.fn()} />);
    expect(screen.getByText('4,9 · 29 reseñas (17 externas)')).toBeTruthy();
    view.rerender(<DirectorySpecialistCard specialist={{ ...specialist, reviewCount: 0 }} onPress={jest.fn()} />);
    expect(screen.getByText('4,9 · 29 reseñas externas')).toBeTruthy();
    view.rerender(<DirectorySpecialistCard specialist={{ ...specialist, reviewCount: null }} onPress={jest.fn()} />);
    expect(screen.getByText('Valoraciones no públicas')).toBeTruthy();
  });

  it('renders supplied directory labels without starting another options request', () => {
    jest.mocked(useProfileOptions).mockClear();
    const profileOptions = { languages: [{ value: 'arabic', label: 'Árabe', aliases: [] }], religions: [], religionEnabled: false, religionNotice: null, religionNoticeVersion: null };
    render(<PublicSpecialistCard variant="directory" specialist={{ ...directorySpecialist, languages: ['arabic'] }} profileOptions={profileOptions} onPress={jest.fn()} />);
    expect(screen.getByText('Árabe')).toBeTruthy();
    expect(useProfileOptions).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    mockedUseTheme.mockReturnValue({
      theme: lightTheme,
      mode: 'light',
      isDark: false,
      setMode: jest.fn(),
    } as unknown as ReturnType<typeof useTheme>);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
  });

  it.each([false, true])('shows comparison facts once and recovers from a failed portrait (compact: %s)', (compactDirectory) => {
    render(<PublicSpecialistCard specialist={directorySpecialist} variant="directory" compactDirectory={compactDirectory} onPress={jest.fn()} />);
    expect(screen.getByText('Online · Presencial · Madrid')).toBeTruthy();
    expect(screen.getByText(directorySpecialist.descriptionExcerpt!)).toBeTruthy();
    expect(screen.getByText('Español, Inglés')).toBeTruthy();
    expect(screen.getByText('+1')).toBeTruthy();
    expect(screen.getByText('4,8 · 12 reseñas')).toBeTruthy();
    expect(screen.getByText(compactDirectory ? '· 8 años de experiencia' : '· 8 años exp.')).toBeTruthy();
    const portrait = screen.getByLabelText('Retrato de Elena Martín');
    fireEvent(portrait, 'error', { nativeEvent: { error: 'Unavailable' } });
    expect(screen.queryByLabelText('Retrato de Elena Martín')).toBeNull();
    expect(screen.getByText('EM')).toBeTruthy();
  });

  it.each([null, 0])('omits undeclared experience (%s)', yearsInPractice => {
    render(<PublicSpecialistCard specialist={{ ...directorySpecialist, yearsInPractice }} variant="directory" onPress={jest.fn()} />);
    expect(screen.queryByLabelText(/de experiencia, declarados/)).toBeNull();
  });

  it('uses the singular and shows experience without a collegiate number', () => {
    render(<PublicSpecialistCard specialist={{ ...directorySpecialist, collegiateNumber: null, yearsInPractice: 1 }} variant="directory" compactDirectory onPress={jest.fn()} />);
    expect(screen.getByText('1 año de experiencia')).toBeTruthy();
  });

  it('keeps private reviews and unavailable location out of the card', () => {
    render(<PublicSpecialistCard specialist={{ ...directorySpecialist, offersInPerson: false, reviewCount: null, rating: null, descriptionExcerpt: null }} variant="directory" onPress={jest.fn()} />);
    expect(screen.getByText('Valoraciones no públicas')).toBeTruthy();
    expect(screen.queryByText(/Madrid/)).toBeNull();
    expect(screen.queryByText(/4,8/)).toBeNull();
    expect(screen.queryByText(directorySpecialist.descriptionExcerpt!)).toBeNull();
  });

  it('uses the matched price and duration, including free and telephone sessions', () => {
    const specialist: PublicSpecialistDirectoryCard = {
      ...directorySpecialist, offersOnline: false, offersInPerson: false, offersPhone: true, pricePerSession: 0,
      matchedOptionId: 'free',
      publicOptions: [
        { specialistId: 'directory-specialist', optionId: 'free', priceCents: 0, durationMinutes: 20, modality: 'PHONE_CALL' },
        { specialistId: 'directory-specialist', optionId: 'paid', priceCents: 7000, durationMinutes: 60, modality: 'PHONE_CALL' },
      ],
    };
    const { rerender } = render(<PublicSpecialistCard specialist={specialist} variant="directory" onPress={jest.fn()} />);
    expect(screen.getByText('Llamada')).toBeTruthy();
    expect(screen.getByText(/Sin coste/)).toBeTruthy();
    expect(screen.getByText('por sesión · 20 min')).toBeTruthy();
    rerender(<PublicSpecialistCard specialist={{ ...specialist, pricePerSession: 70, matchedOptionId: 'paid' }} variant="directory" onPress={jest.fn()} />);
    expect(screen.getByText('70 €')).toBeTruthy();
    expect(screen.queryByText(/Desde/)).toBeNull();
    expect(screen.getByText('por sesión · 60 min')).toBeTruthy();
  });

  it('does not invent a duration for ambiguous prices', () => {
    render(<PublicSpecialistCard specialist={{
      ...directorySpecialist, publicOptions: [
        { specialistId: 'directory-specialist', optionId: 'a', priceCents: 7000, durationMinutes: 45, modality: 'VIDEO_CALL' },
        { specialistId: 'directory-specialist', optionId: 'b', priceCents: 7000, durationMinutes: 60, modality: 'IN_PERSON' },
      ],
    }} variant="directory" onPress={jest.fn()} />);
    expect(screen.getByText('por sesión')).toBeTruthy();
    expect(screen.queryByText(/min$/)).toBeNull();
  });

  it('renders a crawlable profile link and keeps ordinary clicks in SPA navigation', () => {
    const onPress = jest.fn();
    const preventDefault = jest.fn();

    render(
      <PublicSpecialistCard
        specialist={{
          id: 'specialist-1',
          name: 'Elena Martín',
          avatar: 'https://example.com/elena.jpg',
          specialization: 'Psicología sanitaria',
          professionalType: 'PSYCHOLOGIST_HEALTH',
          professionalTypeLabel: 'Psicóloga sanitaria',
          pricePerSession: 70,
          offersOnline: true,
          offersInPerson: false,
          yearsInPractice: 8,
          gradientId: 'salvia-lavanda',
          rating: 4.8,
          reviewCount: 12,
        }}
        variant="featured"
        href="/especialista/specialist-1"
        onPress={onPress}
      />
    );

    const link = screen.getByRole('link');
    expect(link.props.href).toBe('/especialista/specialist-1');

    fireEvent.press(link, {
      nativeEvent: { button: 0 },
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(['featured', 'directory'] as const)('renders initials and an accessible profile without a photo in %s', (variant) => {
    const onPress = jest.fn();
    render(
      <PublicSpecialistCard
        specialist={{
          id: 'specialist-no-photo',
          name: 'Elena Martín',
          avatar: null,
          specialization: 'Psicología sanitaria',
          professionalType: 'PSYCHOLOGIST_HEALTH',
          professionalTypeLabel: 'Psicóloga sanitaria',
          pricePerSession: 70,
          offersOnline: true,
          offersInPerson: false,
          yearsInPractice: null,
          gradientId: 'salvia-lavanda',
          rating: null,
          reviewCount: 0,
        }}
        variant={variant}
        onPress={onPress}
      />
    );

    expect(screen.getByText('EM')).toBeTruthy();
    expect(screen.queryByLabelText('Retrato de Elena Martín')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Abrir el perfil de Elena Martín' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('preserves the browser behavior for modified link clicks', () => {
    const onPress = jest.fn();
    const preventDefault = jest.fn();

    render(
      <PublicSpecialistCard
        specialist={{
          id: 'specialist-2',
          name: 'Lucía Pérez',
          avatar: 'https://example.com/lucia.jpg',
          specialization: 'Psicología sanitaria',
          professionalType: 'PSYCHOLOGIST_HEALTH',
          professionalTypeLabel: 'Psicóloga sanitaria',
          pricePerSession: 65,
          offersOnline: true,
          offersInPerson: false,
          yearsInPractice: 6,
          gradientId: 'salvia-lavanda',
          rating: 4.9,
          reviewCount: 8,
        }}
        variant="featured"
        href="/especialista/specialist-2"
        onPress={onPress}
      />
    );

    fireEvent.press(screen.getByRole('link'), {
      nativeEvent: { button: 0, ctrlKey: true },
      preventDefault,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
  });
});
