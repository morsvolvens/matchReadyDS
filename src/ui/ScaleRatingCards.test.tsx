import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { FormGroup } from '@patternfly/react-core';
import type { FivePointChoice } from '@/domain/fivePointScale';
import { ScaleRatingCards } from './ScaleRatingCards';

function CmoLinearScaleHarness() {
  const [value, setValue] = useState<FivePointChoice>();

  return (
    <FormGroup label="Game temperature (1–5)" fieldId="cmo-temp-1">
      <p id="cmo-temp-criteria">How emotional the contest was.</p>
      <ScaleRatingCards
        name="cmo-temp"
        includeNa={false}
        labels={{ 1: 'Friendly' }}
        value={value}
        onChange={setValue}
        ariaLabel="Game temperature"
        ariaDescribedBy="cmo-temp-criteria"
      />
    </FormGroup>
  );
}

describe('ScaleRatingCards', () => {
  it('selects option 1 when a CMO scale description precedes the cards', () => {
    render(<CmoLinearScaleHarness />);

    expect(document.querySelectorAll('#cmo-temp-1')).toHaveLength(1);

    const visibleCard = screen.getByText('Friendly').closest('label');
    expect(visibleCard).not.toBeNull();
    fireEvent.click(visibleCard!);

    expect(
      (screen.getByRole('radio', { name: /Friendly/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
});
