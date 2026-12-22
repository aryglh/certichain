# Pixel Perfect Replica

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7a4661bb-5ee3-4785-8521-00275887535e).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Solana devnet certificate proofs

The Anchor program stores only the issuer, SHA-256 digest, and Unix timestamp. The certificate
document stays in the browser's local store; code lookup therefore works in that browser, while
hash or file verification can be used elsewhere. On Windows, run Anchor and Solana CLI commands
from WSL with the repository available there.

After installing Rust, the Solana CLI, and Anchor CLI, run these commands from the repository:

```sh
mkdir -p target/deploy
solana-keygen new --no-bip39-passphrase --outfile target/deploy/certichain-keypair.json
anchor keys sync
anchor build
cp target/idl/certichain.json src/idl/certichain.json
solana config set --url devnet
anchor deploy --provider.cluster devnet
anchor keys list
```

The keypair generated in `target/deploy` is only for the program address and is ignored by git;
keep it local and never share it. The CLI deployer wallet must also have enough devnet SOL.
Use the `certichain` address printed by `anchor keys list` as the public
`VITE_CERTICHAIN_PROGRAM_ID` setting in your local app environment (for example, `.env.local`).
Do not put a deployment or wallet keypair in the app. The app RPC is fixed to devnet; Phantom
must be set to Testnet Mode when approving issue transactions.
