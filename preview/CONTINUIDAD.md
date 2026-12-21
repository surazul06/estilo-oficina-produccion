# Continuidad de V10.1

La referencia funcional y visual es b0d5a161. Mantener su navegación, vistas por perfil, formularios, permisos, módulos, datos y comportamiento responsive. Integrar los cambios oficiales por detrás de las pantallas, verificando cada flujo y comparando escritorio y celular antes de sustituir componentes.

La rama de integración compila el cliente de V10.1 y dirige al piloto original para mantener un único origen de datos y sesión. El acceso de integración no ofrece API propia. Para probar la aplicación directamente usar [Equipo](https://estilo-oficina-produccion-63832p0ty-jimenezcardenas27-5861.vercel.app/#/equipo).

No fusionar la rama de integración completa en main. El árbol recupera la versión piloto y no incorpora automáticamente los cambios de la aplicación oficial. Revisar las diferencias contra main antes de trasladar adaptadores. La configuración de Preview nunca debe pasar a producción.
