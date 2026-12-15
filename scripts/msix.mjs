import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { z } from 'zod';

const testName = 'AIInspect.PackagingTest';
const storeIdentity = z.strictObject({
  name: z
    .string()
    .regex(/^[A-Za-z0-9.-]{3,50}$/)
    .refine((name) => name.toLowerCase() !== testName.toLowerCase()),
  publisher: z
    .string()
    .regex(/^CN=[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/)
    .refine((value) => value !== 'CN=00000000-0000-0000-0000-000000000000'),
  display: z
    .string()
    .min(1)
    .max(256)
    .refine(
      (value) =>
        value.trim() === value &&
        !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value) &&
        !/^ms-resource:/i.test(value),
    ),
});

export function packageIdentity(target, env) {
  if (target === 'test')
    return {
      name: testName,
      publisher: 'CN=AI Inspect Packaging Test',
      display: 'AI Inspect Packaging Test',
    };
  assert.equal(target, 'store');
  return storeIdentity.parse({
    name: env.AI_INSPECT_PACKAGE_NAME,
    publisher: env.AI_INSPECT_PUBLISHER,
    display: env.AI_INSPECT_PUBLISHER_DISPLAY_NAME,
  });
}

export function msixVersion(version) {
  const parts = version.split('.');
  assert.equal(parts.length, 3);
  const values = parts.map((part) => {
    assert.match(part, /^(0|[1-9][0-9]{0,4})$/);
    return Number(part);
  });
  // Store major must be positive and the Store reserves the last component.
  values[0]++;
  assert.ok(values.every((value) => value <= 65535));
  return values.join('.') + '.0';
}

export function manifest(identity, version) {
  const display = identity.display
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="${identity.name}" Publisher="${identity.publisher}" Version="${msixVersion(version)}" ProcessorArchitecture="x64"/>
  <Properties>
    <DisplayName>AI Inspect</DisplayName>
    <PublisherDisplayName>${display}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.22000.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Resources><Resource Language="en-US"/><Resource Language="hr-HR"/></Resources>
  <Applications>
    <Application Id="AIInspect" Executable="AI Inspect.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="AI Inspect" Description="Document workflows"
        Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png"
        BackgroundColor="transparent"/>
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>
`;
}

export function squareLogo(source, size) {
  assert.equal(source.width, source.height);
  const output = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const pixel =
        4 *
        (Math.floor(((y + 0.5) * source.height) / size) * source.width +
          Math.floor(((x + 0.5) * source.width) / size));
      source.data.copy(output.data, 4 * (y * size + x), pixel, pixel + 4);
    }
  return PNG.sync.write(output);
}
