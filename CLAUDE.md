# Sistema de diseño
- Fuente de verdad de tokens: theme.css (Tailwind v4, @theme). Figma replica estos tokens como variables (colecciones `global` y `semantic`).
- Usa solo tokens semánticos (bg-bg-primary, text-text-primary, border-border-default, bg-action-primary…), nunca hex sueltos ni colores de la paleta directamente.
- La capa de marca es `brand` (escala 50–950, por defecto blue) y las fuentes `font-body` / `font-display`. Para un cliente nuevo se sustituyen estos valores; el resto del sistema no cambia.
- Temas: Default (por defecto), Inverse y Brand. En Figma son los modos de la colección `semantic`; en código se aplican con la clase `theme-inverse` o `theme-brand` en la sección. No se crean variantes de componente por tema.
- Forma y espacio: usa los roles `rounded-button`, `rounded-input`, `rounded-card`, `rounded-tile`, `rounded-image` y `py-section` en vez de radios y paddings sueltos. Las estrellas de valoración usan `text-rating` / `fill-rating`, no el acento.
- Tipografía responsive con clases de Tailwind (por ejemplo `text-4xl md:text-6xl`), no con variables.
- Los componentes de Figma deben usar Variables, no valores manuales.
- Archivo de Figma: https://www.figma.com/design/2gWZ3yOUNhmPjFHFeDtFXH/DS-DM---Landing-Pages
