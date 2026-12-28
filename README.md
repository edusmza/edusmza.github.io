# Campo VR

Entrenamiento y medición del campo visual en realidad virtual, para personas que perdieron parte de la visión lateral después de un ACV (hemianopsia o cuadrantanopsia, izquierda o derecha). Pensado para **Meta Quest 2 conectado a la PC por Air Link**, igual que [plant-vr-viewer](https://github.com/edusmza/plant-vr-viewer), del que toma el contexto gráfico, la forma de abrir la sesión VR, la vista en la PC y el parche de three.js.

Es **un solo archivo HTML**. No instala nada, funciona sin internet y los datos quedan en la PC.

> No es un dispositivo médico ni un estudio diagnóstico. Es un complemento de la rehabilitación, para usar con el acuerdo del equipo tratante.

## Uso

1. En la app Meta Quest Link: Configuración → General → *Runtime de OpenXR* → "Establecer Meta Quest Link como activo" (solo la primera vez).
2. Conectá los lentes por **Air Link** y recién después abrí `dist/campo-vr.html` en **Chrome** o **Edge**.
3. En la pantalla *Hoy*, tocá **Pasar el sonido a los lentes** y permití el micrófono (Chrome lo exige para mostrar los parlantes; no se graba nada). Otra opción: elegir *Oculus Virtual Audio Device* como salida en Windows.
4. Completá las condiciones de uso y apretá **Empezar la evaluación en VR**.
5. De ahí en más, **Empezar la sesión en VR**: ejercicios del día, medición y guardado automático.

Abrí siempre el mismo archivo, en la misma carpeta y el mismo navegador: ahí están guardados los datos. Descargá un respaldo por semana desde *Ajustes*.

**Sin PC:** se puede instalar en los Quest como una app más. Ver [INSTALAR-EN-QUEST.md](INSTALAR-EN-QUEST.md).

## Mediciones

| Prueba | Qué da | Cuándo |
|---|---|---|
| Campo visual rápido | % de puntos vistos y límite en grados | Al final de cada sesión |
| Campo visual completo | Lo mismo, más la luz más tenue vista en cada punto (4 brillos) | Al inicio y cada 10 sesiones |
| Borde del campo | Isóptera cinética en 8 direcciones | Al inicio y cuando se quiera |
| Exploración libre | Tiempo para encontrar una luz con ojos y cabeza libres, hasta 56° | Al final de cada sesión |
| Prueba de atención | Estrellas omitidas por lado (tamizaje de negligencia) | Al inicio y cuando se quiera |

Controles de calidad: estímulos en la mancha ciega, que primero se ubica (Heijl-Krakauer), cambios del punto central y presentaciones sin luz. Una prueba que no los pasa se guarda marcada y no entra en los gráficos.

La aplicación dice "mejoró" solo cuando la mediana de las tres últimas mediciones se aparta de la mediana de las tres primeras más que la variación propia de esa persona, con un mínimo de 10 puntos porcentuales, 4° o 0,25 s. Esos mínimos son criterio de diseño, no valores publicados.

### Límites

- El Quest 2 no tiene seguimiento ocular y muestra unos 40° a cada lado. Lo que el lente no llega a mostrar se excluye, no se cuenta como "no visto".
- El brillo no está calibrado: comparar solo con los mismos lentes. Los dB son relativos al visor, no de Humphrey.
- La prueba cinética resta unos 2° por el tiempo de reacción (la luz avanza a 5°/s).

## Ejercicios

Diez niveles cada uno; sube con 85 % de aciertos y baja con menos de 60 %.

| Ejercicio | Base | Respaldo |
|---|---|---|
| Luces y sonidos | Estimulación audiovisual coincidente, el doble del lado afectado | Mejor |
| Buscar el número | Entrenamiento sacádico exploratorio | Mejor |
| Seguir la esfera | 3D-MOT con sonido espacial | Prometedor, estudio piloto en VR |
| Saltos de mirada, Números en orden, La góndola | Exploración y barrido visual | Parcial, adaptaciones propias |
| Lectura | Ancla visual en el borde afectado | Parcial |
| La esquina | Detección de vehículos | Diseño propio, sin validar |

Se excluyeron a propósito la estimulación con parpadeo y la discriminación de movimiento en la zona ciega: sus ensayos aleatorizados no mostraron ventaja frente al control.

## Fuentes

- Pollock y col., Cochrane 2019: https://pmc.ncbi.nlm.nih.gov/articles/PMC6532331
- Rowe y col., SEARCH, 2025 (barrido en papel): https://pmc.ncbi.nlm.nih.gov/articles/PMC12446690/
- Roth y col., 2009 (búsqueda sacádica): https://pubmed.ncbi.nlm.nih.gov/19171828/
- Diana y col. (audiovisual): https://pmc.ncbi.nlm.nih.gov/articles/PMC11625917
- Universidad de Bolonia, 2016 (audiovisual): https://pmc.ncbi.nlm.nih.gov/articles/PMC4877493
- 3D-MOT en Quest: https://www.medrxiv.org/content/10.1101/2024.01.25.24301666.full.pdf
- Cavanaugh y col. (discriminación de movimiento): https://doi.org/10.1016/j.ophtha.2020.11.020
- Entrenamiento audiovisual en VR, Reino Unido: https://www.hra.nhs.uk/planning-and-improving-research/application-summaries/research-summaries/hemianopia-rehabilitation-using-vr/
- Perimetría cinética en Quest 2: https://pubmed.ncbi.nlm.nih.gov/37027637/

## Rendimiento en los lentes solos

- Ninguna escena supera las 13 órdenes de dibujo por ojo (medido con `renderer.info`; la góndola usaba 241).
- 90 cuadros por segundo, con los sombreadores compilados antes de cada prueba.
- Nitidez pareja en todo el visor: three.js reduce la de los bordes por defecto, y acá los bordes son lo que se mide.
- Cada ítem guarda el porcentaje de cuadros perdidos. Si pasa de 3 %, la sesión siguiente baja un paso la nitidez.

## Desarrollo

Node.js 18 o superior.

```bash
npm install
npm run build      # genera dist/campo-vr.html e index.html
npm test           # lógica: campimetría, estadística, guardado, plan
npm run test:e2e   # Chrome + Quest 2 emulado + paciente simulado (variable CHROME = ruta del navegador)
```

- `src/core/`: lógica sin gráficos. `src/tasks/`: mediciones y ejercicios. `src/engine/`: VR, sonido y carteles. `src/ui/`: pantalla de la PC. `src/app.js`: conduce la sesión.

## Voz

Las consignas están grabadas en `src/voz/clips.json` con [Piper](https://github.com/OHF-Voice/piper1-gpl) y la voz es_MX "claude" (Apache 2.0). Si se cambia una frase en `src/voz/frases.js` hay que volver a grabar con `scripts/voz.py`.

## Licencia

MIT. Usa [three.js](https://threejs.org) (MIT) y la tipografía [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) (SIL OFL 1.1), del Braille Institute, diseñada para baja visión.
