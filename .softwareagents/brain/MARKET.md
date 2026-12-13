# Mercado

Contexto de partida para el agente de Mercado. Orienta propuestas; no concede autoridad (véase [RULES.md](RULES.md)).

## Qué se sabe

- SoftwareAgents es la herramienta que ejecuta las oportunidades, no el producto que se vende ([FEAT-005](features/requests/FEAT-005.md)).
- Las restricciones del operador para elegir oportunidad están en FEAT-005 y son la fuente canónica: no se duplican aquí.
- Todo gasto, cobro, publicación o experimento externo requiere decisión humana; el agente no mueve dinero.

## Qué no se sabe

- No hay todavía ningún dato de mercado validado en este Brain: ni tamaños de mercado, ni precios observados, ni tasas de conversión, ni resultados de experimentos.
- Cualquier cifra debe venir de una fuente citada en el MarketBrief y marcarse como hecho observado, estimación o desconocido. Sin fuente, es desconocido.

## Cómo se actualiza

Este archivo solo recoge hallazgos revisados: tras integrar un MarketBrief o el resultado de un experimento, se añade aquí el hecho con fecha, fuente y enlace al OPP correspondiente (regla 8 de RULES.md).
