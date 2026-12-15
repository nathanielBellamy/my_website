import { render, screen } from '@testing-library/angular';
import { PrivacyPolicyComponent } from './privacy-policy.component';

describe('PrivacyPolicyComponent', () => {
  it('renders the Privacy Policy title with a watercolor surface', async () => {
    await render(PrivacyPolicyComponent);

    expect(screen.getByTestId('privacy-policy-header').textContent).toContain('Privacy Policy');
    expect(screen.getByTestId('privacy-policy-title-watercolor-surface')).toBeTruthy();
  });
});
