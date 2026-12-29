# Plantão na Fornalha

Jogo de terror e sobrevivência em 3D para Android, no estilo clássico de "vigie as câmeras até as 06:00", com pizzaria, personagens e sons próprios.

**Baixar:** abra a aba *Releases* deste repositório no celular e toque em `PlantaoNaFornalha.apk`.

## O que tem
- Escritório com duas portas, duas luzes, monitor, energia e relógio
- 9 câmeras e 10 portas, todas controláveis pelo mapa do monitor
- Bento (urso), Lila (coelha), Tico (tucano) e Faísca (raposa), cada um com um comportamento
- Noites 1 a 6 e noite personalizada, com progresso salvo
- Modo solo offline e multiplayer de 2 a 4 jogadores com código de sala

## Multiplayer
Não há servidor para hospedar: o anfitrião roda a partida e as mensagens passam por servidores MQTT públicos gratuitos (EMQX, HiveMQ ou Mosquitto). Eles não têm garantia de disponibilidade e não são privados; só trafegam apelidos, o código da sala e o estado do jogo. O anfitrião precisa ficar com o jogo aberto.

## Desenvolvimento
`src/` (jogo), `android/` (app), `test/` (testes). Cada envio para `main` gera, testa num emulador e publica o APK.
Usa [three.js](https://threejs.org) (licença MIT).
