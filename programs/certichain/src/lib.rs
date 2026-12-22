use anchor_lang::prelude::*;

// Run `anchor keys sync` with the generated program keypair before building.
declare_id!("11111111111111111111111111111111");

#[program]
pub mod certichain {
    use super::*;

    pub fn simpan_bukti(ctx: Context<SimpanBukti>, hash: [u8; 32]) -> Result<()> {
        let bukti = &mut ctx.accounts.bukti;
        bukti.pencatat = ctx.accounts.pencatat.key();
        bukti.hash = hash;
        bukti.waktu = Clock::get()?.unix_timestamp;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(hash: [u8; 32])]
pub struct SimpanBukti<'info> {
    #[account(
        init,
        payer = pencatat,
        space = 8 + 32 + 32 + 8,
        seeds = [b"bukti", hash.as_ref()],
        bump
    )]
    pub bukti: Account<'info, Bukti>,
    #[account(mut)]
    pub pencatat: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Bukti {
    pub pencatat: Pubkey,
    pub hash: [u8; 32],
    pub waktu: i64,
}
