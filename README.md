# vijor-cedula-pa

Para trabajar con la **cédula de identidad panameña** en formularios, APIs y bases de datos:

- **`normalize`:** una sola forma canónica (`8-901-1234`). Acepta espacios, guiones tipográficos (– — −), caracteres de ancho completo, minúsculas y ceros a la izquierda. Nunca convierte O en 0 ni I en 1.
- **`parse` y `validate`:** detectan el tipo (nacimiento por provincia del 1 al 13, `PE`, `N`, `E` y los sufijos `AV` y `PI`) y revisan los rangos de tomo y folio. Si rechazan, dan un **código estable** y un **mensaje en español listo para mostrar**, que nunca repite lo que escribió el usuario.
- **`mask`:** devuelve `8-XXX-1234`, la única forma que debería salir del sistema (logs, pantallas, correos).
- **`redactText`:** enmascara las cédulas que aparezcan en texto libre (notas, motivos, comentarios) antes de guardarlo o escribirlo en los logs. Devuelve el texto normalizado (NFKC) y sin caracteres invisibles, para que una cédula no se esconda detrás de ellos. A veces también enmascara algo que parece cédula, como una fecha `12-12-2023`; es preferible a dejar pasar una.
- **Dígito verificador:** no hay un algoritmo oficial publicado, así que **no se inventa ninguno**. `dv.status` vale `no_configurado` por defecto y se puede inyectar.
- Pura, sin dependencias y sin E/S. Ninguna función lanza. Resiste entradas hostiles: inyección, homógrafos y cadenas de 100 000 caracteres sin ReDoS.

## Instalación

Copia `src/index.ts` a tu proyecto: es un solo archivo, sin dependencias. Sirve tal cual con Node 22.18 o posterior (que ejecuta TypeScript directamente), con `tsx`, Bun, Deno o cualquier bundler (Next.js, Vite, esbuild).

También se puede instalar desde GitHub, pero **Node no ejecuta TypeScript dentro de `node_modules`**. Así instalado, solo funciona a través de un bundler, `tsx` o Bun:

```bash
npm install github:vijor-networks/vijor-cedula-pa
```

## Uso

```ts
import { validate, redactText } from "@vijor-networks/cedula-pa";

const r = validate(form.cedula);
if (!r.ok) return showError(r.message);        // «El código de provincia debe estar entre 1 y 13.»
guardar({ cedula: r.canonical });              // compara y busca SIEMPRE por la canónica
log.info({ cedula: r.masked });                // 8-XXX-1234

nota = redactText(nota);                       // «...cédula 8-XXX-1234...»
```

| Código de error | Cuándo |
|---|---|
| `vacia` | Entrada vacía |
| `formato_invalido` | Sin guiones o sin exactamente tres bloques |
| `bloque_vacio` | Algún bloque vacío (`8--1234`) |
| `provincia_invalida` | Provincia fuera del rango 1 a 13 |
| `prefijo_desconocido` | Prefijo que no es provincia, `PE`, `N`, `E` ni `AV`/`PI` |
| `caracter_invalido` | Letras u otros caracteres en el tomo o el folio |
| `bloque_muy_largo` | Tomo de más de 4 dígitos o folio de más de 6 |
| `tomo_fuera_de_rango` / `folio_fuera_de_rango` | Tomo o folio igual a cero |

Avisos que no bloquean: `ceros_a_la_izquierda_eliminados`, `letras_no_verificadas_oficialmente`, `pe_descontinuada_desde_2002`, `e_provincia_fuera_de_rango` y `dv_no_verificado`.

## Buenas prácticas

- Guarda la cédula **cifrada**. Para buscarla, usa un **HMAC con sal del sistema** de la forma canónica, nunca la cédula en claro.
- La cédula completa nunca debe ir en URLs, parámetros de consulta, logs ni mensajes de error.

## Variables y secretos

Esta pieza no usa ninguno.

## Pruebas

```bash
npm test
```

Todas las cédulas de las pruebas son **sintéticas**.

## Licencia

MIT © 2026 Vijor Networks
