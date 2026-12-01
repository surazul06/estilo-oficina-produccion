# Probar el diseño en tu computadora

Necesitas Bun instalado. Los comandos se escriben en la Terminal, **dentro de la carpeta del proyecto**.

```bash
cd ~/estilo-oficina-produccion
```

```bash
git pull && bun install
```

```bash
bun run demo
```

Un solo comando: rehace la base `demo.db` (un usuario por rol y la OP Z0100-164 cargada), elige puertos libres y levanta todo. Al terminar imprime una línea como:

```text
Demo lista: abre  http://localhost:43121
```

Abre **esa** dirección (el número cambia cada vez) y entra con la clave `demo1234`:

| Rol | Correo |
|---|---|
| Ventas | ventas@demo.pe |
| Diseño | diseno@demo.pe |
| Coordinación | coordinacion@demo.pe |
| Planta | planta@demo.pe |
| Almacén | almacen@demo.pe |
| Gerencia | gerencia@demo.pe |

Un ítem de la OP ya está aprobado, con avance, stock y fecha de entrega para ver las pantallas con datos. Cada rol ve y puede hacer cosas distintas: pruébalos.

Para apagar todo: `Ctrl + C` en esa terminal. Cada `bun run demo` borra y rehace `demo.db` (no toca ninguna otra base y no se conecta a internet), así que primero apaga el anterior.
