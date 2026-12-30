# Molotov

A first-person horror game for the browser. The theatre closed in 1987. They never found the dog.

## Play

**[Play it here](https://moezbenaissa2024-cmd.github.io/molotov/)**

To run your own copy, open `index.html` from a web server (opening the file directly does not work). There is nothing to build or install.

- **Play alone** starts in the lobby by yourself.
- **Play with others** joins everyone who typed the same lobby code. Stand in the square for your group size to go in.
- **Play in VR** appears when a headset is connected.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Walk, look | WASD, mouse | left thumb, right thumb |
| Run, duck | Shift, C | Run, Duck |
| Use, grab, throw | E, click | Use, Throw |
| Flashlight | F | Light |
| Items | 1 to 6 | tap the item |
| Map, pause | M, Esc | tap the task, tap the pause button |

## Online play

On an ordinary website the game uses PeerJS and its public meeting server to introduce players, then they connect to each other directly. That means players in the same lobby can see each other's IP address. The number of players is limited to 10 per group. There is no chat.

## Credits

- Hound: [Nightmare Hound](https://opengameart.org/content/nightmare-hound) by piacenti, [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/). Changed: new skeleton, skin and movement.
- Commander: Centurion Heavy Assault Mech by [Lagst](https://sketchfab.com/Lagst). Sketchfab Standard licence: this one is not a free licence, so do not take the model from here and reuse it.
- Win scene: Cyber Djinn by [dark_igorek](https://sketchfab.com/dark_igorek), [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: animated for this game.
- Props and surfaces: [Poly Haven](https://polyhaven.com), CC0.
- Code libraries: [three.js](https://threejs.org) (MIT), [cannon-es](https://github.com/pmndrs/cannon-es) (MIT), [PeerJS](https://peerjs.com) (MIT).
- Sounds are made by the game itself while it runs.
