# POSTO 24H

Jogo de terror de anomalias para a VibeJam (dezembro de 2026). Você é o atendente da madrugada num posto de beira de estrada: a cada hora faz a ronda e decide se tudo está igual (bate o ponto) ou se algo mudou (liga pra central). Aguente até as 6h.

Feito em three.js, sem build: é só servir a pasta.

```
python -m http.server 5174
```

- `game.js`: o jogo inteiro
- `models/`, `textures/`, `sounds/`: assets otimizados para a web
- `tools/`: scripts que geram e comprimem os assets (Tripo, Poly Haven, Freesound)
- `CREDITOS.md`: créditos de todos os assets
