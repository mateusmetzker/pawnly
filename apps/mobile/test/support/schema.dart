import 'repo.dart';

/// O contrato publicado (`openapi/pawnly-v1.json`) e um validador do pedaço de JSON Schema que
/// ele usa, para conferir o que o app envia e o que a api falsa dos testes devolve.
final Map<String, dynamic> openApi = (readRepoJson('openapi/pawnly-v1.json') as Map).cast<String, dynamic>();

Map<String, dynamic> _schemas() => ((openApi['components'] as Map)['schemas'] as Map).cast<String, dynamic>();

/// As violações de [value] contra o schema `components/schemas/[name]`; vazia quando confere.
List<String> violations(String name, Object? value) {
  final schema = _schemas()[name];
  if (schema == null) return ['o contrato não tem o schema $name'];
  final found = <String>[];
  _check((schema as Map).cast<String, dynamic>(), value, name, found);
  return found;
}

bool _isType(String type, Object? value) => switch (type) {
  'object' => value is Map,
  'array' => value is List,
  'string' => value is String,
  'integer' => value is int,
  'number' => value is num,
  'boolean' => value is bool,
  'null' => value == null,
  _ => throw StateError('tipo desconhecido: $type'),
};

void _check(Map<String, dynamic> schema, Object? value, String path, List<String> found) {
  final ref = schema[r'$ref'] as String?;
  if (ref != null) {
    _check((_schemas()[ref.split('/').last] as Map).cast<String, dynamic>(), value, path, found);
    return;
  }
  for (final union in const ['oneOf', 'anyOf']) {
    final options = schema[union] as List?;
    if (options == null) continue;
    final results = [
      for (final option in options)
        () {
          final inner = <String>[];
          _check((option as Map).cast<String, dynamic>(), value, path, inner);
          return inner;
        }(),
    ];
    if (!results.any((inner) => inner.isEmpty)) {
      results.sort((a, b) => a.length.compareTo(b.length));
      found.add('$path não confere com nenhuma opção de $union: ${results.first.join('; ')}');
    }
  }
  final type = schema['type'] as String?;
  if (type != null && !_isType(type, value)) {
    found.add('$path devia ser $type, veio $value');
    return;
  }
  if (schema.containsKey('const') && value != schema['const']) found.add('$path devia ser ${schema['const']}');
  final allowed = schema['enum'] as List?;
  if (allowed != null && !allowed.contains(value)) found.add('$path fora de $allowed: $value');
  if (value is String) {
    final pattern = schema['pattern'] as String?;
    if (pattern != null && !RegExp(pattern).hasMatch(value)) found.add('$path fora do formato: $value');
    final min = schema['minLength'] as int?;
    final max = schema['maxLength'] as int?;
    if (min != null && value.length < min) found.add('$path curto demais');
    if (max != null && value.length > max) found.add('$path longo demais');
  }
  if (value is num) {
    final min = schema['minimum'] as num?;
    final max = schema['maximum'] as num?;
    if (min != null && value < min) found.add('$path abaixo de $min');
    if (max != null && value > max) found.add('$path acima de $max');
  }
  if (value is List) {
    final min = schema['minItems'] as int?;
    final max = schema['maxItems'] as int?;
    if (min != null && value.length < min) found.add('$path com menos de $min itens');
    if (max != null && value.length > max) found.add('$path com mais de $max itens');
    final items = schema['items'] as Map?;
    if (items != null) {
      for (var i = 0; i < value.length; i++) {
        _check(items.cast<String, dynamic>(), value[i], '$path[$i]', found);
      }
    }
  }
  if (value is Map) {
    final properties = (schema['properties'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{};
    for (final required in (schema['required'] as List?) ?? const []) {
      if (!value.containsKey(required)) found.add('$path sem o campo $required');
    }
    final extra = schema['additionalProperties'];
    for (final entry in value.entries) {
      final property = properties[entry.key] as Map?;
      if (property != null) {
        _check(property.cast<String, dynamic>(), entry.value, '$path.${entry.key}', found);
      } else if (extra == false) {
        found.add('$path com campo fora do contrato: ${entry.key}');
      } else if (extra is Map) {
        _check(extra.cast<String, dynamic>(), entry.value, '$path.${entry.key}', found);
      }
    }
  }
}
