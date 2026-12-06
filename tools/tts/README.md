# TTS setup

1. Install [Docker](https://docs.docker.com/get-docker/).
2. Generate a unique random token for this deployment. Set `AUTHORIZATION_TOKEN`
   in the Compose environment or the ignored `tools/tts/.env` file.
3. Set `TTS_HTTP_TOKEN` to the same token in the game's private
   `config/secrets.txt`. Set `TTS_HTTP_URL` to `http://localhost:5002` when the
   API runs on the same host. Use HTTPS for a remote deployment.
4. Run `docker compose up -d` in `tools/tts`. Docker may take a while to build
   the service on its first run.

The API requires a token at startup. To rotate it, update both configurations
and recreate the TTS API container before reconnecting the game server.
