import React from 'react';
import { useDiscoveryRevalidation } from '../../../../hooks/useDiscoveryRevalidation';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { lightTheme } from '../../../../constants/theme';
import { useTheme } from '../../../../contexts/ThemeContext';
import * as sessionsService from '../../../../services/sessionsService';
import { SelectableAvailabilityPreview } from '../SelectableAvailabilityPreview';
import { PATIENT_CALENDAR_WARNING } from '../../../../services/externalCalendarContracts';

jest.mock('../../../../hooks/useDiscoveryRevalidation', () => ({ useDiscoveryRevalidation: jest.fn() }));

jest.mock('../../../../contexts/ThemeContext', () => ({
  useTheme: jest.fn(),
}));

jest.mock('../../../../services/sessionsService', () => ({
  getAvailableSlotDay: jest.fn(),
}));

const mockedUseTheme = jest.mocked(useTheme);
const mockedSessionsService = jest.mocked(sessionsService);

describe('SelectableAvailabilityPreview', () => {
  beforeEach(() => {
    mockedUseTheme.mockReturnValue({
      theme: lightTheme,
      mode: 'light',
      isDark: false,
      setMode: jest.fn(),
    } as unknown as ReturnType<typeof useTheme>);
    mockedSessionsService.getAvailableSlotDay.mockResolvedValue({ slots: [
      { startTime: '11:05', endTime: '12:05', available: true },
    ] });
  });

  afterEach(() => jest.clearAllMocks());

  it('keeps the calendar warning with its day when revisiting cached slots', async () => {
    const slots = [{ startTime: '11:05', endTime: '12:05', available: true }];
    mockedSessionsService.getAvailableSlotDay
      .mockResolvedValueOnce({ slots, verification: { status: 'STALE', checkedAt: null } })
      .mockResolvedValueOnce({ slots, verification: { status: 'VERIFIED', checkedAt: '2099-07-29T08:00:00Z' } });
    render(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={jest.fn()} />);
    await screen.findByText(PATIENT_CALENDAR_WARNING);
    fireEvent.press(screen.getByTestId('availability-date-2099-07-30'));
    await screen.findByText('11:05');
    expect(screen.queryByText(PATIENT_CALENDAR_WARNING)).toBeNull();
    fireEvent.press(screen.getByTestId('availability-date-2099-07-29'));
    await screen.findByText(PATIENT_CALENDAR_WARNING);
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a slow request when the parent redraws with new callbacks', async () => {
    let resolve: (day: sessionsService.AvailableSlotDay) => void = () => undefined;
    mockedSessionsService.getAvailableSlotDay.mockReturnValue(new Promise(done => { resolve = done; }));
    const view = render(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={() => undefined} />);
    for (let i = 0; i < 20; i++) {
      view.rerender(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={() => undefined} onValidationChange={() => undefined} />);
    }
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ slots: [{ startTime: '11:05', endTime: '12:05', available: true }] }));
    expect(screen.getByText('11:05')).toBeTruthy();
  });

  it('does not cache a failed day as empty and retries it when revisited', async () => {
    mockedSessionsService.getAvailableSlotDay.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ slots: [] })
      .mockResolvedValueOnce({ slots: [{ startTime: '11:05', endTime: '12:05', available: true }] });
    render(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={jest.fn()} />);
    await screen.findByText('No pudimos cargar este día.');
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('availability-date-2099-07-30'));
    await screen.findByText('No hay horas libres este día.');
    fireEvent.press(screen.getByTestId('availability-date-2099-07-29'));
    await screen.findByText('11:05');
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(3);
  });

  it('recovers a failed day with one explicit retry and no automatic loop', async () => {
    mockedSessionsService.getAvailableSlotDay.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ slots: [{ startTime: '11:05', endTime: '12:05', available: true }] });
    render(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={jest.fn()} />);
    await screen.findByText('No pudimos cargar este día.');
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('Reintentar'));
    await screen.findByText('11:05');
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(2);
  });

  it('loads the new service duration and ignores a late response from the previous option', async () => {
    const oldSlot = { startTime: '09:00', endTime: '10:00', available: true };
    const newSlot = { startTime: '12:05', endTime: '12:10', available: true };
    let resolveOld: (day: sessionsService.AvailableSlotDay) => void = () => {};
    mockedSessionsService.getAvailableSlotDay.mockImplementation((_id, _date, optionId) => optionId === 'old'
      ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve({ slots: [newSlot] }));
    const onSlotChange = jest.fn();
    const base = { specialistId: 'specialist-1', nextAvailable: '2099-07-29', onSlotChange };
    const view = render(<SelectableAvailabilityPreview {...base} optionId="old" />);
    view.rerender(<SelectableAvailabilityPreview {...base} optionId="new" />);
    await waitFor(() => expect(screen.getByText('12:05')).toBeTruthy());
    await act(async () => resolveOld({ slots: [oldSlot] }));
    expect(screen.queryByText('09:00')).toBeNull();
    fireEvent.press(screen.getByText('12:05'));
    expect(onSlotChange).toHaveBeenLastCalledWith({ date: '2099-07-29', slot: newSlot });
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledWith('specialist-1', '2099-07-29', 'new', undefined, false);
  });

  it('selects a slot without navigating and deselects it on a second press', async () => {
    const onSlotChange = jest.fn();
    const slot = { startTime: '11:05', endTime: '12:05', available: true };
    const view = render(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        selectedSlot={null}
        onSlotChange={onSlotChange}
      />,
    );

    await waitFor(() => expect(screen.getByText('11:05')).toBeTruthy());
    fireEvent.press(screen.getByText('11:05'));
    expect(onSlotChange).toHaveBeenLastCalledWith({ date: '2099-07-29', slot });

    view.rerender(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        selectedSlot={{ date: '2099-07-29', slot }}
        onSlotChange={onSlotChange}
      />,
    );
    fireEvent.press(screen.getByText('11:05'));
    expect(onSlotChange).toHaveBeenLastCalledWith(null);
  });

  it('keeps loading and empty availability states honest', async () => {
    mockedSessionsService.getAvailableSlotDay.mockResolvedValue({ slots: [] });
    render(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        onSlotChange={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('No hay horas libres este día.')).toBeTruthy();
    });
  });
  it('offers four weeks of horizontally navigable dates', async () => {
    render(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        onSlotChange={jest.fn()}
      />,
    );

    expect(screen.getByText('Próximos 28 días')).toBeTruthy();
    expect(screen.getByTestId('availability-date-2099-07-29')).toBeTruthy();
    expect(screen.getByTestId('availability-date-2099-08-25')).toBeTruthy();
    expect(screen.getByLabelText('Ver días anteriores')).toBeTruthy();
    expect(screen.getByLabelText('Ver días siguientes')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('11:05')).toBeTruthy());
  });

  it('clears a selected slot when the user changes to another date', async () => {
    const onSlotChange = jest.fn();
    const slot = { startTime: '11:05', endTime: '12:05', available: true };
    render(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        selectedSlot={{ date: '2099-07-29', slot }}
        onSlotChange={onSlotChange}
      />,
    );

    await waitFor(() => expect(screen.getByText('11:05')).toBeTruthy());
    fireEvent.press(screen.getByTestId('availability-date-2099-07-30'));

    expect(onSlotChange).toHaveBeenLastCalledWith(null);
    await waitFor(() => {
      expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledWith(
        'specialist-1',
        '2099-07-30',
        undefined, undefined, false,
      );
    });
  });

  it('invalidates cached slots and selection when the specialist changes', async () => {
    const onSlotChange = jest.fn();
    mockedSessionsService.getAvailableSlotDay
      .mockResolvedValueOnce({ slots: [{ startTime: '09:00', endTime: '10:00', available: true }] })
      .mockResolvedValueOnce({ slots: [{ startTime: '16:00', endTime: '17:00', available: true }] });
    const view = render(
      <SelectableAvailabilityPreview
        specialistId="specialist-1"
        nextAvailable="2099-07-29T10:00:00.000Z"
        selectedSlot={null}
        onSlotChange={onSlotChange}
      />,
    );

    await waitFor(() => expect(screen.getByText('09:00')).toBeTruthy());
    view.rerender(
      <SelectableAvailabilityPreview
        specialistId="specialist-2"
        nextAvailable="2099-07-29T10:00:00.000Z"
        selectedSlot={null}
        onSlotChange={onSlotChange}
      />,
    );

    await waitFor(() => {
      expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledWith(
        'specialist-2',
        '2099-07-29',
        undefined, undefined, false,
      );
      expect(screen.getByText('16:00')).toBeTruthy();
    });
    expect(screen.queryByText('09:00')).toBeNull();
    expect(onSlotChange).toHaveBeenLastCalledWith(null);
  });

  it('revalidates the visible date without clearing a valid selection, then removes an unavailable slot', async () => {
    const slot = { startTime: '11:05', endTime: '12:05', available: true };
    const onSlotChange = jest.fn();
    render(<SelectableAvailabilityPreview
      specialistId="specialist-1"
      nextAvailable="2099-07-29"
      selectedSlot={{ date: '2099-07-29', slot }}
      onSlotChange={onSlotChange}
    />);
    await screen.findByText('11:05');
    const reload = () => jest.mocked(useDiscoveryRevalidation).mock.calls.at(-1)![0]();
    await act(async () => { reload(); });
    await waitFor(() => expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(2));
    expect(onSlotChange).not.toHaveBeenCalled();
    mockedSessionsService.getAvailableSlotDay.mockResolvedValueOnce({ slots: [] });
    await act(async () => { reload(); });
    await waitFor(() => expect(onSlotChange).toHaveBeenCalledWith(null));
  });

  it('does not start another availability request while a slow read is pending', async () => {
    let resolve: (day: sessionsService.AvailableSlotDay) => void = () => undefined;
    mockedSessionsService.getAvailableSlotDay.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    render(<SelectableAvailabilityPreview specialistId="specialist-1" nextAvailable="2099-07-29" onSlotChange={jest.fn()} />);
    await waitFor(() => expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(1));
    await act(async () => { jest.mocked(useDiscoveryRevalidation).mock.calls.at(-1)![0](); });
    expect(mockedSessionsService.getAvailableSlotDay).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ slots: [{ startTime: '11:05', endTime: '12:05', available: true }] }));
    expect(screen.getByText('11:05')).toBeTruthy();
  });
});
