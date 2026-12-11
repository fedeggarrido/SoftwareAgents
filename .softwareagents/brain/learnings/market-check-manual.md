# Prueba manual de OPPORTUNITY_CHECK (SA-069)

Fecha: 2026-12-11. Participantes: Fede (decide) y Claude (redacta e investiga).
Aquí solo va lo genérico: el contenido de las ideas queda fuera del repo a propósito.

## Qué se probó

- 2 ideas pasadas por la checklist con datos observados: un producto digital de bajo precio (descartado en P3, P4, P7 y P8) y un complemento de software regulado (descartado en P3 y P10).
- 4 candidatas más se filtraron antes de la checklist completa: dos por P3 (competencia gratis u oficial) y el resto por falta de encaje con Fede.

## Preguntas que aportaron

- **P1**: separar a quien usa de quien paga cambió el segmento en la primera respuesta.
- **P2**: obligó a decidir el formato de la oferta.
- **P3**: la más rentable. Una búsqueda de competidores tumbó tres ideas, sobre todo cuando la alternativa es gratis u oficial.
- **P4**: destapó que «lo he visto en internet» prueba que hay oferta, no demanda.
- **P7 + P9**: buscar precios publicados reales, con moneda y clase, convirtió un «desconocido» en datos en una búsqueda.
- **P10**: detectó que casi todo el contenido de «gana dinero vendiendo X» lo escriben plataformas que cobran al vendedor.

## Preguntas que sobraron o llegaron tarde

- **P12 y P13**: no se llegaron a usar, porque las ideas cayeron antes. Tienen sentido solo para una idea que sobreviva a P1–P4.
- **P5 y P6**: con el borrador redactado por la IA, el humano no los corrigió. Aportan poco hasta que hay evidencia de demanda.

## Sesgos observados

1. **Complacencia con el borrador**: con el método «la IA redacta y el humano corrige», el humano aceptó un bloque sin corregirlo. Todo lo redactado por la IA debe quedar como `assumed` hasta que el humano aporte un hecho.
2. **Fuentes con incentivo**: los artículos sobre «cómo vender X» suelen venir de plataformas que cobran a quien vende.
3. **Generar ideas sin conocer al emprendedor**: cuatro ideas cayeron por gusto, no por mercado. Ningún principio P1–P13 cubre el encaje con quien emprende.

## Cambios propuestos para el agente (fase B)

- **Pregunta previa al check** (antes de investigar): qué le interesa a la persona, qué sabe hacer, cuánto trato con clientes acepta y si se ve dos años con la idea. Va como criterio de entrada, no como principio nuevo.
- **Orden de coste**: P3 (competencia, sobre todo gratis u oficial) y P4 primero; P5–P13 solo si la idea sobrevive.
- **Cada dato con fuente y clase** (observado / estimado / supuesto / desconocido); funcionó bien y debe ser obligatorio.
- **No generar listas de ideas a ciegas**: sin la pregunta previa, el agente gasta búsquedas en ideas que el humano descarta por gusto.
