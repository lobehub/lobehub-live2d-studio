import { createStaticStyles } from '@lobehub/ui';

/** layout only: every colour, radius and size comes from Lobe UI components and `cssVar` tokens */
export const styles = createStaticStyles(({ css, cssVar }) => ({
  root: css`
    position: fixed;
    inset: 0;
    overflow: hidden;
    color: ${cssVar.colorText};
    background: ${cssVar.colorBgLayout};
    font-family: ${cssVar.fontFamily};

    &::before {
      pointer-events: none;
      content: '';
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(${cssVar.colorFillSecondary} 1px, transparent 1px),
        linear-gradient(90deg, ${cssVar.colorFillSecondary} 1px, transparent 1px);
      background-size: 40px 40px;
    }
  `,
  stage: css`
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
  `,
  left: css`
    position: absolute;
    inset-block: 12px;
    inset-inline-start: 12px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    width: 352px;

    &::-webkit-scrollbar {
      display: none;
    }
  `,
  right: css`
    position: absolute;
    inset-block: 12px;
    inset-inline-end: 12px;
    overflow-y: auto;
    width: 320px;
    scrollbar-width: thin;
  `,
  top: css`
    pointer-events: none;
    position: absolute;
    inset-block-start: 12px;
    inset-inline: 376px 352px;
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    justify-content: safe center;
    overflow-x: auto;
    padding-block: 2px;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    > * {
      flex: none;
    }

    > * {
      pointer-events: auto;
    }
  `,
  toast: css`
    pointer-events: none;
    position: absolute;
    inset-block-end: 24px;
    inset-inline: 0;
    display: flex;
    justify-content: center;
  `,
  drop: css`
    position: absolute;
    z-index: 30;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;

    font-size: 20px;

    background: ${cssVar.colorFillSecondary};
    border: 2px dashed ${cssVar.colorTextTertiary};
  `,
  checker: css`
    background: repeating-conic-gradient(${cssVar.colorFillSecondary} 0 25%, ${cssVar.colorFillQuaternary} 0 50%) 0 0 / 10px 10px;
    border-radius: ${cssVar.borderRadiusSM};
  `,
  mono: css`
    font-family: ${cssVar.fontFamilyCode};
  `,
  sticky: css`
    position: sticky;
    z-index: 2;
    inset-block-start: 0;
  `,
}));
