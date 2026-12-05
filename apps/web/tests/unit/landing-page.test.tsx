import { render, screen, fireEvent, act } from '@testing-library/react';
import { LandingPage, formatNgn } from '@/features/landing/landing-page';

describe('LandingPage', () => {
  it('renders the hero with primary calls to action', () => {
    render(<LandingPage />);

expect(
screen.getByRole('heading', {
name: /sell every day, with or without internet/i,
}),
).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /get started now/i }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /join waitlist/i })[0],
    ).toHaveAttribute('href', '#waitlist');
  });

  it('renders the solution, pricing, FAQ and newsletter sections', () => {
    render(<LandingPage />);

expect(
screen.getByRole('heading', {
name: /everything you need to run the whole shop/i,
}),
).toBeInTheDocument();
expect(
screen.getByRole('heading', { name: /simple pricing in naira/i }),
).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /frequently asked questions/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /latest news/i }),
    ).toBeInTheDocument();
expect(
screen.getByRole('heading', { name: /get shop tips/i }),
).toBeInTheDocument();
});

it('renders the updated sector strip and feature copy', () => {
render(<LandingPage />);

expect(
screen.getByText(/trusted by businesses across umuahia, warri, benin, ph/i),
).toBeInTheDocument();
expect(screen.getByText('Factories')).toBeInTheDocument();
expect(
screen.getByRole('heading', { name: /fast offline pos/i }),
).toBeInTheDocument();
expect(
screen.getByRole('heading', { name: /money accurate to the kobo/i }),
).toBeInTheDocument();
expect(
screen.getByRole('heading', { name: /keep selling/i }),
).toBeInTheDocument();
});

it('switches pricing between monthly and yearly billing', async () => {
    render(<LandingPage />);

    const yearly = screen.getByRole('button', { name: 'Yearly' });
    await act(async () => {
      fireEvent.click(yearly);
    });

    expect(yearly).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Monthly' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    // Premium plan: ₦49,500/mo monthly vs ₦450,000/yr yearly.
    expect(screen.getByText(/₦450,000/)).toBeInTheDocument();
    // Enterprise tier shows Custom pricing in both billing modes.
    expect(screen.getByText('Custom')).toBeInTheDocument();
  });

  it('shows monthly pricing and Custom for the Enterprise tier', () => {
    render(<LandingPage />);

    // Basic plan monthly price.
    expect(screen.getByText(/₦25,000/)).toBeInTheDocument();
    // Enterprise tier shows Custom pricing instead of an amount.
    expect(screen.getByText('Custom')).toBeInTheDocument();
  });

 it('submits newsletter signup to the waitlist endpoint', async () => {
const fetchMock = jest.fn().mockResolvedValue({
ok: true,
json: () => Promise.resolve({ data: { subscribed: true } }),
});
global.fetch = fetchMock as unknown as typeof fetch;
try {
render(<LandingPage />);

const email = screen.getByLabelText(/email address/i);
await act(async () => {
fireEvent.change(email, { target: { value: 'ada@example.ng' } });
fireEvent.click(screen.getByRole('button', { name: /get started/i }));
});

expect(fetchMock).toHaveBeenCalledWith(
expect.stringContaining('/waitlist'),
expect.objectContaining({ method: 'POST' }),
);
expect(
await screen.findByRole('status'),
).toHaveTextContent(/you're on the list/i);
} finally {
jest.restoreAllMocks();
delete (global as { fetch?: unknown }).fetch;
}
});

it('shows an error when the waitlist endpoint rejects', async () => {
const fetchMock = jest.fn().mockResolvedValue({
ok: false,
json: () =>
Promise.resolve({
error: { message: 'That email does not look right.' },
}),
});
global.fetch = fetchMock as unknown as typeof fetch;
try {
render(<LandingPage />);

const email = screen.getByLabelText(/email address/i);
await act(async () => {
fireEvent.change(email, { target: { value: 'ada@example.ng' } });
fireEvent.click(screen.getByRole('button', { name: /get started/i }));
});

expect(
await screen.findByRole('alert'),
).toHaveTextContent(/does not look right/i);
} finally {
jest.restoreAllMocks();
delete (global as { fetch?: unknown }).fetch;
}
});

 it('expands and collapses FAQ answers', async () => {
    render(<LandingPage />);

    const question = screen.getByRole('button', {
      name: /what is flowos\?/i,
    });
    expect(question).toHaveAttribute('aria-expanded', 'true');

    await act(async () => {
      fireEvent.click(question);
    });
    expect(question).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {
      fireEvent.click(question);
    });
    expect(question).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/reporting in one place/i)).toBeInTheDocument();
  });
});

describe('formatNgn', () => {
  it('formats minor units with thousands grouping', () => {
    expect(formatNgn(2500000)).toBe('₦25,000');
    expect(formatNgn(45000000)).toBe('₦450,000');
  });

  it('returns null for missing or non-finite input', () => {
    expect(formatNgn(undefined)).toBeNull();
    expect(formatNgn(NaN)).toBeNull();
  });
});
