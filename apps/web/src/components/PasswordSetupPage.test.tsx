import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { PasswordSetupPage } from './PasswordSetupPage';

vi.mock('../firebase', () => ({ firebaseAuth: {} }));
vi.mock('firebase/auth', () => ({ confirmPasswordReset: vi.fn(), verifyPasswordResetCode: vi.fn() }));
beforeEach(() => { vi.mocked(verifyPasswordResetCode).mockResolvedValue('igorvianat@gmail.com'); vi.mocked(confirmPasswordReset).mockResolvedValue(undefined); });
afterEach(cleanup);
describe('cadastro de senha por convite', () => {
  it('valida o código e mostra a conta destinatária', async () => {
    render(<PasswordSetupPage code="convite" />);
    expect(await screen.findByText('igorvianat@gmail.com')).toBeTruthy();
    expect(verifyPasswordResetCode).toHaveBeenCalledWith({}, 'convite');
  });
  it('não envia senhas diferentes ao Firebase', async () => {
    render(<PasswordSetupPage code="convite" />);
    await screen.findByText('igorvianat@gmail.com');
    fireEvent.change(screen.getByLabelText('Senha', { exact: true }), { target: { value: 'senha-segura-123' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'outra-senha-1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar senha' }));
    expect(await screen.findByText('As senhas precisam ser iguais.')).toBeTruthy();
    expect(confirmPasswordReset).not.toHaveBeenCalled();
  });
  it('confirma a senha e oferece retorno ao login', async () => {
    render(<PasswordSetupPage code="convite" />);
    await screen.findByText('igorvianat@gmail.com');
    for (const label of ['Senha', 'Confirmar senha']) fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value: 'senha-segura-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar senha' }));
    expect(await screen.findByRole('link', { name: 'Entrar no Forge' })).toBeTruthy();
    expect(confirmPasswordReset).toHaveBeenCalledWith({}, 'convite', 'senha-segura-123');
  });
  it('bloqueia formulário para link expirado', async () => {
    vi.mocked(verifyPasswordResetCode).mockRejectedValueOnce(new Error('expired'));
    render(<PasswordSetupPage code="expirado" />);
    expect(await screen.findByText('Link inválido ou expirado. Solicite um novo convite.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cadastrar senha' })).toBeNull();
  });
});
