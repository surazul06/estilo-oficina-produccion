# Probar el diseño en tu computadora

Necesitas Bun instalado. Los comandos se escriben en la Terminal, dentro de la carpeta del proyecto.

```bash
git pull
```

```bash
bun install
```

```bash
bun run demo
```

Crea `demo.db` con un usuario por rol (clave `demo-12345`) y la OP Z0100-164 cargada. Un ítem ya tiene avance, stock y fecha de entrega para ver las pantallas con datos.

En una terminal:

```bash
bun run dev:demo
```

En otra terminal:

```bash
bun run web
```

Abre http://localhost:5173 y entra con `diseno@demo.pe`, `planta@demo.pe`, `almacen@demo.pe`, `coordinacion@demo.pe`, `ventas@demo.pe` o `gerencia@demo.pe`. Cada rol ve y puede hacer cosas distintas: pruébalos.

`bun run demo` borra y rehace `demo.db` cada vez; no toca ninguna otra base ni se conecta a internet.
