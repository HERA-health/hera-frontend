import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { lightTheme } from '../../../../constants/theme';
import { useTheme } from '../../../../contexts/ThemeContext';
import { ReviewsSection } from '../ReviewsSection';
import { canReviewSpecialist, requestPublicReviewLink } from '../../../../services/reviewsService';

jest.mock('../../../../contexts/ThemeContext', () => ({
  useTheme: jest.fn(),
}));

jest.mock('../../../../services/reviewsService', () => ({
  canReviewSpecialist: jest.fn(),
  requestPublicReviewLink: jest.fn(),
}));

jest.mock('../../../sessions/components/ReviewModal', () => ({
  __esModule: true,
  default: ({
    visible,
    sessionId,
    specialistAvatar,
  }: {
    visible: boolean;
    sessionId: string;
    specialistAvatar?: string;
  }) => {
    const { Text } = require('react-native');
    return visible ? <Text>Review modal {sessionId} {specialistAvatar ?? 'no-avatar'}</Text> : null;
  },
}));

const mockedUseTheme = jest.mocked(useTheme);
const mockedCanReviewSpecialist = jest.mocked(canReviewSpecialist);
const mockedRequestPublicReviewLink = jest.mocked(requestPublicReviewLink);

describe('ReviewsSection', () => {
  beforeEach(() => {
    mockedUseTheme.mockReturnValue({
      theme: lightTheme,
      mode: 'light',
      isDark: false,
      setMode: jest.fn(),
    } as unknown as ReturnType<typeof useTheme>);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('keeps the summary visible and expands external sources independently of the HERA opinions', () => {
    const reviews = Array.from({ length: 4 }, (_, index) => ({
      id: String(index), rating: 5, text: 'Opinión local ' + index, date: '2026-11-01', authorName: 'Paciente',
    }));
    render(<ReviewsSection editorial specialistId="spec" rating={5} reviewCount={4} reviews={reviews}
      combinedReviews={{ rating: 4.8, reviewCount: 12 }}
      reviewSources={[{ provider: 'DOCTORALIA', url: 'https://www.doctoralia.es/ana', rating: 4.7, reviewCount: 8, declaredAt: '2026-10-19T13:00:00Z' }]} />);
    expect(screen.getByText('Valoraciones')).toBeTruthy();
    expect(screen.getByText('4,8')).toBeTruthy();
    expect(screen.getByText('12 valoraciones, 4 en HERA y 8 en otras plataformas')).toBeTruthy();
    const sources = () => screen.getByRole('button', { name: '8 reseñas en otras plataformas' });
    expect(sources().props.accessibilityState.expanded).toBe(false);
    expect(screen.queryByText('Doctoralia')).toBeNull();
    expect(screen.getByText('Opinión local 1')).toBeTruthy();
    expect(screen.queryByText('Opinión local 2')).toBeNull();
    fireEvent.press(sources());
    expect(sources().props.accessibilityState.expanded).toBe(true);
    expect(screen.getByLabelText('4,7 sobre 5')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Doctoralia' })).toBeTruthy();
    expect(screen.getByText('(8 reseñas)')).toBeTruthy();
    expect(screen.getByText(/Declaradas el 19/)).toBeTruthy();
    expect(screen.getByText(/HERA no las verifica/)).toBeTruthy();
    fireEvent.press(screen.getByText('Cargar más opiniones (2)'));
    expect(screen.getByText('Opinión local 3')).toBeTruthy();
    fireEvent.press(sources());
    expect(screen.queryByText('Doctoralia')).toBeNull();
    expect(screen.getByText('Opinión local 3')).toBeTruthy();
    fireEvent.press(screen.getByText('Ver menos opiniones'));
    expect(screen.queryByText('Opinión local 2')).toBeNull();
    fireEvent.press(screen.getByText('Cómo se revisan'));
    expect(screen.getByText(/La media en HERA es de 5,0/)).toBeTruthy();
    fireEvent.press(screen.getByText('Cómo se revisan'));
    expect(screen.queryByText(/La media en HERA/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Deja tu opinión' }));
    expect(screen.getByText('Recibe tu enlace verificado')).toBeTruthy();
  });

  it('keeps an existing Maps link visible without assuming a score', () => {
    render(<ReviewsSection editorial specialistId="spec" rating={0} reviewCount={0} reviews={[]}
      reviewSources={[{ provider: 'GOOGLE', url: 'https://maps.app.goo.gl/fixture', rating: null, reviewCount: null, declaredAt: null }]} />);
    expect(screen.getByText('Ver opiniones en Google')).toBeTruthy();
    expect(screen.queryByText('Sin reseñas todavía')).toBeNull();
    expect(screen.queryByText(/0 valoraciones/)).toBeNull();
  });

  it('presents external ratings alone without a verified claim', () => {
    render(<ReviewsSection editorial specialistId="spec" rating={0} reviewCount={0} reviews={[]}
      combinedReviews={{ rating: 4.9, reviewCount: 17 }}
      reviewSources={[
        { provider: 'DOCTORALIA', url: 'https://www.doctoralia.es/nombre-apellido', rating: 4.8, reviewCount: 9, declaredAt: '2026-10-19T13:00:00Z' },
        { provider: 'GOOGLE', url: 'https://maps.app.goo.gl/test', rating: 5, reviewCount: 8, declaredAt: '2026-10-19T13:00:00Z' },
      ]} />);
    expect(screen.getByText('17 valoraciones de otras plataformas')).toBeTruthy();
    expect(screen.queryByText('Cómo se revisan')).toBeNull();
    expect(screen.queryByText('Google')).toBeNull();
    fireEvent.press(screen.getByText('17 reseñas en otras plataformas'));
    expect(screen.getByText('Google')).toBeTruthy();
    expect(screen.getByText('Doctoralia')).toBeTruthy();
    expect(screen.getByText('(8 reseñas)')).toBeTruthy();
    expect(screen.getByText('(9 reseñas)')).toBeTruthy();
    expect(screen.queryByText(/verificadas/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Deja tu opinión' })).toBeTruthy();
  });

  it('shows the actual hostname next to a declared platform only when the patient opens the breakdown', () => {
    render(<ReviewsSection editorial specialistId="spec" rating={0} reviewCount={0} reviews={[]}
      combinedReviews={{ rating: 4.8, reviewCount: 37 }}
      reviewSources={[{ provider: 'CUSTOM_46e64fdf-f405-4432-9338-2763661aa082', customName: 'Unobravo',
        url: 'https://www.unobravo.com/es/ana', rating: 4.8, reviewCount: 37, declaredAt: '2026-12-20T13:00:00Z' }]} />);
    expect(screen.queryByText('Unobravo')).toBeNull();
    fireEvent.press(screen.getByText('37 reseñas en otras plataformas'));
    expect(screen.getByText('Unobravo')).toBeTruthy();
    expect(screen.getByText('www.unobravo.com')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Unobravo, www.unobravo.com' })).toBeTruthy();
    expect(screen.getByText(/HERA no las verifica/)).toBeTruthy();
  });

  it('shows a single HERA opinion without an external disclosure or a load-more button', () => {
    render(<ReviewsSection editorial specialistId="spec" rating={5} reviewCount={1} reviews={[
      { id: 'one', rating: 5, authorName: 'Paciente', date: '2026-10-01', text: 'Una opinión de HERA.' },
    ]} />);
    expect(screen.getByText('1 valoración en HERA')).toBeTruthy();
    expect(screen.queryByText(/otras plataformas/)).toBeNull();
    expect(screen.getByText('Una opinión de HERA.')).toBeTruthy();
    expect(screen.queryByText(/Cargar más/)).toBeNull();
  });

  it('renders verified reviews inside a collapsible modern surface', () => {
    render(
      <ReviewsSection
        specialistId="specialist-1"
        rating={5}
        reviewCount={1}
        reviews={[{
          id: 'review-1',
          rating: 5,
          text: 'Me ayudó mucho desde la primera sesión.',
          authorName: 'Paciente',
          date: '2026-06-15T10:00:00.000Z',
        }]}
      />
    );

    expect(screen.getByText('5,0 · 1 reseña verificada')).toBeTruthy();
    expect(screen.getByText(/Me ayudó mucho/)).toBeTruthy();
    expect(screen.getByText('Sesión verificada')).toBeTruthy();
    expect(screen.getByText('Añadir tu opinión')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Cerrar Reseñas de clientes'));
    expect(screen.queryByText(/Me ayudó mucho/)).toBeNull();
    fireEvent.press(screen.getByLabelText('Abrir Reseñas de clientes'));
    expect(screen.getByText(/Me ayudó mucho/)).toBeTruthy();
  });

  it('shows the verified review CTA when there are no reviews', () => {
    render(<ReviewsSection specialistId="specialist-1" rating={0} reviewCount={0} reviews={[]} />);

    expect(screen.getByText('Reseñas de clientes')).toBeTruthy();
    expect(screen.getByText('Sin reseñas todavía')).toBeTruthy();
    expect(screen.getByText(/Los pacientes ya pueden añadir opiniones verificadas/)).toBeTruthy();
    expect(screen.getByText('Añadir tu opinión')).toBeTruthy();
  });

  it('opens the review modal directly for eligible authenticated clients', async () => {
    mockedCanReviewSpecialist.mockResolvedValue({
      canReview: true,
      sessionId: 'session-direct-1',
      mode: 'CREATE',
    });

    render(
      <ReviewsSection
        specialistId="specialist-1"
        specialistName="Dra. Elena"
        specialistAvatar="https://cdn.hera.test/elena.jpg"
        rating={0}
        reviewCount={0}
        reviews={[]}
        isAuthenticated
        isClient
      />
    );

    fireEvent.press(screen.getByText('Añadir tu opinión'));

    expect(await screen.findByText('Review modal session-direct-1 https://cdn.hera.test/elena.jpg')).toBeTruthy();
    expect(mockedCanReviewSpecialist).toHaveBeenCalledWith('specialist-1');
    expect(mockedRequestPublicReviewLink).not.toHaveBeenCalled();
  });

  it('shows a clear blocked state for authenticated clients without completed sessions', async () => {
    mockedCanReviewSpecialist.mockResolvedValue({
      canReview: false,
      reason: 'NO_COMPLETED_SESSION',
    });

    render(
      <ReviewsSection
        specialistId="specialist-1"
        rating={0}
        reviewCount={0}
        reviews={[]}
        isAuthenticated
        isClient
      />
    );

    fireEvent.press(screen.getByText('Añadir tu opinión'));

    expect(await screen.findByText(
      'Para dejar una reseña necesitas haber completado una sesión HERA con este especialista.'
    )).toBeTruthy();
  });

  it('keeps the email verification flow for anonymous visitors', () => {
    render(<ReviewsSection specialistId="specialist-1" rating={0} reviewCount={0} reviews={[]} />);

    fireEvent.press(screen.getByText('Añadir tu opinión'));

    expect(screen.getByText('Recibe tu enlace verificado')).toBeTruthy();
    expect(screen.getByText(/Solo se enviará si este email corresponde/)).toBeTruthy();
  });
});
