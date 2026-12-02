import { toPlan } from './plan';

describe('toPlan', () => {
  it('convierte el precio de texto a número', () => {
    const plan = toPlan({ id: 1, name: 'Básico', monthly_price: '29.90' });

    // Con decimales mejor toBeCloseTo: 0.1 + 0.2 no es exactamente 0.3 en JavaScript
    expect(plan.monthlyPrice).toBeCloseTo(29.9);
  });
});
