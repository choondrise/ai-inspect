import brandLogoUrl from '../../assets/branding/ai-inspect-logo.png?inline';

export { brandLogoUrl };

export function BrandLogo() {
  return <img className="brand-logo" src={brandLogoUrl} alt="" />;
}
