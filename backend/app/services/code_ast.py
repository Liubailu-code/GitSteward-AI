"""Extract definitions, imports and lexical calls from supported source files."""

from dataclasses import dataclass, field
from pathlib import PurePosixPath

import tree_sitter_python
import tree_sitter_typescript
from tree_sitter import Language, Node, Parser

GRAMMARS = {
    ".py": Language(tree_sitter_python.language()),
    ".ts": Language(tree_sitter_typescript.language_typescript()),
    ".tsx": Language(tree_sitter_typescript.language_tsx()),
}
for extension in (".js", ".jsx", ".cjs", ".mjs"):
    GRAMMARS[extension] = GRAMMARS[".tsx"]

DEFINITIONS = {
    "function_definition": "function",
    "function_declaration": "function",
    "generator_function_declaration": "function",
    "method_definition": "function",
    "class_definition": "class",
    "class_declaration": "class",
    "interface_declaration": "interface",
    "type_alias_declaration": "type",
    "enum_declaration": "enum",
}


@dataclass
class ParsedFile:
    symbols: list[dict] = field(default_factory=list)
    imports: list[tuple[str, str, str]] = field(default_factory=list)
    calls: list[tuple[str | None, str, int]] = field(default_factory=list)


def module_name(path: str) -> str:
    source = PurePosixPath(path).with_suffix("")
    parts = source.parts[:-1] if source.name in {"__init__", "index"} else source.parts
    return ".".join(parts)


def _text(node: Node | None) -> str:
    return node.text.decode("utf-8", errors="replace") if node is not None else ""


def _python_imports(node: Node) -> list[tuple[str, str, str]]:
    module = _text(node.child_by_field_name("module_name"))
    imports = []
    for child in node.children_by_field_name("name"):
        target = _text(child.child_by_field_name("name") or child)
        alias = _text(child.child_by_field_name("alias")) or target.split(".")[0]
        imports.append((alias, module or target, target if module else ""))
    return imports


def _typescript_imports(node: Node) -> list[tuple[str, str, str]]:
    module = _text(node.child_by_field_name("source")).strip("'\"")
    clause = next((child for child in node.named_children if child.type == "import_clause"), None)
    imports = []
    if clause is not None:
        for child in clause.named_children:
            if child.type == "named_imports":
                for specifier in child.named_children:
                    name = _text(specifier.child_by_field_name("name"))
                    alias = _text(specifier.child_by_field_name("alias")) or name
                    imports.append((alias, module, name))
            elif child.type == "namespace_import":
                imports.append((_text(child.named_children[-1]), module, ""))
            elif child.type == "identifier":
                imports.append((_text(child), module, "default"))
    return imports or [("", module, "")]


def parse_source(path: str, text: str) -> ParsedFile:
    extension = PurePosixPath(path).suffix.lower()
    grammar = GRAMMARS.get(extension)
    result = ParsedFile()
    if grammar is None:
        return result
    tree = Parser(grammar).parse(text.encode())
    stack = [(tree.root_node, (), None)]
    module = module_name(path)
    while stack:
        node, scopes, owner = stack.pop()
        kind = DEFINITIONS.get(node.type)
        if node.type == "variable_declarator":
            value = node.child_by_field_name("value")
            kind = "function" if value is not None and value.type in {"arrow_function", "function_expression"} else "variable"
        name = _text(node.child_by_field_name("name")) if kind else ""
        if name and not name.startswith(("{", "[")):
            scopes = (*scopes, name)
            owner = ".".join((module, *scopes))
            result.symbols.append({
                "name": name, "qualified_name": owner, "kind": kind,
                "start_line": node.start_point.row + 1, "end_line": node.end_point.row + 1,
            })
        if node.type in {"import_from_statement", "import_statement"} and extension == ".py":
            result.imports.extend(_python_imports(node))
        elif node.type == "import_statement":
            result.imports.extend(_typescript_imports(node))
        elif node.type in {"call", "call_expression"}:
            callee = node.child_by_field_name("function")
            if callee is not None and callee.type in {"identifier", "attribute", "member_expression"}:
                result.calls.append((owner, _text(callee), node.start_point.row + 1))
        stack.extend((child, scopes, owner) for child in reversed(node.named_children))
    return result


def resolve_module(path: str, imported: str) -> str:
    if not imported.startswith("."):
        return imported.replace("/", ".")
    parent = list(PurePosixPath(path).parts[:-1])
    if PurePosixPath(path).suffix == ".py":
        level = len(imported) - len(imported.lstrip("."))
        return ".".join([*parent[:len(parent) - level + 1], imported[level:]]).strip(".")
    for part in imported.split("/"):
        if part == ".." and parent:
            parent.pop()
        elif part not in {"", ".", ".."}:
            parent.append(part)
    return module_name("/".join(parent)) if parent else ""
