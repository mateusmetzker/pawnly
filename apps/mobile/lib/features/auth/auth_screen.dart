import 'package:flutter/material.dart';

import '../../api/api_client.dart';
import '../../app.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

/// Entrar ou criar conta com e-mail e senha. O app exige conta: sem convidado e sem Google (DA-10).
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _signup = false;
  bool _age13 = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  String? _check() {
    if (_email.text.trim().isEmpty) return T.needEmail;
    if (_password.text.isEmpty) return T.needPassword;
    if (_signup && _password.text.length < 8) return T.shortPassword;
    if (_signup && !_age13) return T.needAge13;
    return null;
  }

  Future<void> _submit() async {
    if (_busy) return;
    final problem = _check();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final state = AppScope.read(context);
    final email = _email.text.trim();
    try {
      if (_signup) {
        await state.signUp(email: email, password: _password.text);
      } else {
        await state.signIn(email: email, password: _password.text);
      }
    } on ApiException catch (error) {
      final retry = error.details['retryAfterSec'];
      if (mounted) setState(() => _error = T.apiError(error.code, retryAfterSec: retry is num ? retry.toInt() : null));
    } on NetworkException {
      if (mounted) setState(() => _error = T.networkError);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final em = context.em;
    return PawnlyPage(
      children: [
        AppHeader(
          leading: const Mark(),
          title: _signup ? T.signupTitle : T.loginTitle,
          subtitle: T.authSubtitle,
        ),
        if (state.sessionExpired) const FeedbackBar(T.sessionExpired, tone: FeedbackTone.no, icon: 'lock'),
        PipSay(_signup ? T.signupPip : T.loginPip),
        GlassCard(
          child: AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                LabeledField(
                  label: T.email,
                  field: Field(
                    key: const ValueKey('email'),
                    controller: _email,
                    label: T.email,
                    hint: T.emailHint,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.email],
                    enabled: !_busy,
                  ),
                ),
                SizedBox(height: em * .8),
                LabeledField(
                  label: T.password,
                  note: _signup ? T.passwordNote : null,
                  field: Field(
                    key: const ValueKey('password'),
                    controller: _password,
                    label: T.password,
                    obscure: true,
                    autofillHints: [_signup ? AutofillHints.newPassword : AutofillHints.password],
                    onSubmitted: (_) => _submit(),
                    enabled: !_busy,
                  ),
                ),
                if (_signup) ...[
                  SizedBox(height: em * .6),
                  SwitchRow(label: T.age13, value: _age13, onChanged: (value) => setState(() => _age13 = value)),
                  SizedBox(height: em * .3),
                  Text(T.noRecovery, style: ts(context, size: .83, color: context.tk.ink3)),
                ],
              ],
            ),
          ),
        ),
        if (_error != null) FeedbackBar(_error!, tone: FeedbackTone.no, icon: 'x'),
        PButton(
          _signup ? T.signupSubmit : T.loginSubmit,
          key: const ValueKey('auth-submit'),
          arrow: true,
          onPressed: _busy ? null : _submit,
        ),
        PButton(
          _signup ? T.toLogin : T.toSignup,
          key: const ValueKey('auth-toggle'),
          ghost: true,
          onPressed: _busy
              ? null
              : () => setState(() {
                  _signup = !_signup;
                  _error = null;
                }),
        ),
      ],
    );
  }
}
