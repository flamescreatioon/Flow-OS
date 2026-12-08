import { render, screen, fireEvent } from '@testing-library/react';
import { DashboardTour, TOUR_COMPLETED_KEY } from '@/features/onboarding/dashboard-tour';

function renderTour(onDone: () => void = jest.fn()): { onDone: () => void } {
  render(<DashboardTour onDone={onDone} />);
  return { onDone };
}

describe('DashboardTour', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders steps in order with next and back', () => {
    renderTour();
    expect(screen.getByText('Meet your dashboard')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Make your first sale')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Meet your dashboard')).toBeInTheDocument();
  });

  it('sets the completion flag and calls onDone on skip', () => {
    const onDone = jest.fn();
    renderTour(onDone);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(window.localStorage.getItem(TOUR_COMPLETED_KEY)).toBe('1');
    expect(onDone).toHaveBeenCalled();
  });

  it('finishes on the last step via the dashboard CTA', () => {
    const onDone = jest.fn();
    renderTour(onDone);
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(screen.getByText("You're set")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to dashboard' }));
    expect(window.localStorage.getItem(TOUR_COMPLETED_KEY)).toBe('1');
    expect(onDone).toHaveBeenCalled();
  });
});
