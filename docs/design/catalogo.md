# Catálogo de piezas de las ventanas

Léelo antes de diseñar, programar o revisar una pantalla. Cada pantalla se compone con estas
piezas. Si ninguna sirve, dilo y explica por qué antes de inventar otra; si la nueva se queda,
se añade aquí en el mismo cambio.

Las fotos son de la aplicación real, a 390 px de ancho. Las correcciones que dieron lugar a
estas reglas están en [gusto.md](gusto.md).

## Antes de elegir piezas

1. Di en una frase qué viene a hacer aquí la persona.
2. Elige una acción principal. El resto pesa menos o se pliega.
3. Ordena: qué pasa, qué hay que hacer, el detalle.
4. Quita. Si una frase no cambia lo que la persona hará, sobra.

## Qué pieza usar

| Necesitas                              | Pieza                               | Código                                              |
| -------------------------------------- | ----------------------------------- | --------------------------------------------------- |
| Varias cosas que se abren              | Lista de filas                      | `.panel-list` con filas `.inbox-entry`              |
| Ir a otras pantallas                   | Lista de filas cortas               | `.panel-list` con `.inbox-entry.panel-link`         |
| Encender o apagar algo                 | Fila con interruptor                | `ui/Checkbox.tsx`                                   |
| Abrir algo desde Ajustes               | Fila con flecha                     | `ui/MenuItem.tsx`                                   |
| Elegir una de dos o tres opciones      | Segmentos unidos                    | `.setting-segments`                                 |
| Contar que algo falla o falta          | Aviso: icono, título, motivo, botón | `NoticeIcon` y `.panel-notice`; `ui/PanelError.tsx` |
| Mostrar datos de una cosa              | Filas de nombre y valor             | secciones de `TaskDetail.css`                       |
| Decir en qué estado está               | Etiqueta con icono y texto          | `StatusChip.tsx`                                    |
| Decir quién lo hace                    | Retrato del personaje               | `Portrait.tsx`                                      |
| Explicación larga que casi nadie leerá | Desplegable                         | `more` en `ui/Checkbox.tsx`; `.panel-fold`          |

## Lista de filas

Una sola superficie, líneas finas entre filas y **la fila entera es el botón**. El icono va a la
izquierda, el texto en medio y la flecha en el borde derecho. El título dice qué es; debajo, en
tono suave, el tipo y la clave.

| Mal                                            | Bien                                       |
| ---------------------------------------------- | ------------------------------------------ |
| ![Botones sueltos por fila](img/lista-mal.png) | ![Filas que se pulsan](img/lista-bien.png) |

Mal: cada fila lleva su botón y cada botón mide distinto, así que los bordes bailan.

## Ajustes

Grupos con nombre. Cada fila: título, **una** frase corta y su control en el borde derecho.

| Mal                                      | Bien                                           |
| ---------------------------------------- | ---------------------------------------------- |
| ![Columna de texto](img/ajustes-mal.png) | ![Grupos con su control](img/ajustes-bien.png) |

Un permiso es la excepción a «una frase»: lo que se instala o se comparte se lee sin desplegar
nada y antes de activarlo.

## Avisos y accesos

El aviso dice primero qué pasa y debajo por qué o qué hacer. Los accesos a otras pantallas son
filas, no una tanda de botones que salta de línea.

| Mal                                               | Bien                                            |
| ------------------------------------------------- | ----------------------------------------------- |
| ![Párrafo y botones sueltos](img/accesos-mal.png) | ![Título, motivo y filas](img/accesos-bien.png) |

## Medidas

- Separación entre bloques `--space-5`; dentro de una fila `--space-3` y `--space-4`.
- Fila de 60 px o más; zona táctil de 44 px como mínimo.
- Título de sección `--section-size`; texto `--reading-size`, nunca menos de 14 px.
- Superficies, líneas y tonos: los tokens de `webview-ui/src/index.css`. Ningún color suelto.

## Lo que se comprueba solo

`server/src/designLayoutChecks.ts` mide la pantalla en las capturas del diseñador y en las
pruebas de navegador, y la rechaza si encuentra:

- `ragged-actions`: botones de una lista que no empiezan y acaban en el mismo punto.
- `wrapped-buttons`: tres o más botones de distinto ancho que saltan de línea.
- `text-block`: un texto visible de más de 220 caracteres seguidos.

Pasar estas comprobaciones no hace buena una pantalla; solo descarta fallos conocidos.
