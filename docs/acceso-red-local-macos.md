# Acceso a la red local en macOS

macOS puede aplicar el permiso de red local de Condui a los procesos de su terminal integrada. Por eso, un comando puede alcanzar un dispositivo desde Terminal.app y fallar desde Condui.

Los paquetes de desarrollo y distribución declaran `NSLocalNetworkUsageDescription` para explicar el acceso cuando macOS solicita autorización. Si Condui ya aparece en Ajustes del Sistema → Privacidad y seguridad → Red local, habilita su acceso. El permiso se aplica a la terminal local. En una pestaña SSH, el comando se ejecuta desde el equipo remoto.

[Privacidad de red local en macOS](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)
