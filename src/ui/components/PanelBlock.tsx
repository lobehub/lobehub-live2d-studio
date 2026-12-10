import { Block, createStaticStyles } from '@lobehub/ui';
import type { ComponentProps } from 'react';

const panelStyles = createStaticStyles(({ css, cssVar }) => ({
  panel: css`
    background: ${cssVar.colorBgContainer};
  `,
}));

/** An outlined card that floats over the stage: opaque, so the stage's background grid never shows through it. */
export function PanelBlock({ className, ...props }: ComponentProps<typeof Block>) {
  return <Block className={[panelStyles.panel, className].filter(Boolean).join(' ')} variant={'outlined'} {...props} />;
}
