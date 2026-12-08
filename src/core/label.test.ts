import { describe, expect, it } from 'vitest';
import { renderLabel } from './label';
import { readableTextColor } from './color';

const match = { stage: 'prod', project: 'shop', service: 'argocd' };

describe('renderLabel', () => {
  it('renders the default template', () => {
    expect(renderLabel('{stage}', match)).toBe('prod');
  });

  it('renders several placeholders and literal text', () => {
    expect(renderLabel('{project} / {stage} – {service}', match)).toBe('shop / prod – argocd');
  });

  it('leaves unknown placeholders as literal text', () => {
    expect(renderLabel('{stage} {region} {}', match)).toBe('prod {region} {}');
  });

  it('leaves placeholders for missing parts as literal text', () => {
    expect(renderLabel('{stage}/{project}', { stage: 'dev' })).toBe('dev/{project}');
  });
});

describe('readableTextColor', () => {
  it('picks white on dark and black on light backgrounds', () => {
    expect(readableTextColor('#000000')).toBe('#ffffff');
    expect(readableTextColor('#dc2626')).toBe('#ffffff');
    expect(readableTextColor('#ffffff')).toBe('#000000');
    expect(readableTextColor('#f59e0b')).toBe('#000000');
  });
});
