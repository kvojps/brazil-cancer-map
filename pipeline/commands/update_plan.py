"""Plan ordered update acceptance groups without files or source construction."""

from collections.abc import Sequence

from pipeline.sources.registry import SourceDefinition, validate_registry

type UpdatePlan = list[list[str]]


def plan_update(selected: Sequence[str], registry: Sequence[SourceDefinition]) -> UpdatePlan:
    """Validate selection and expand registry relations into ordered name groups."""
    validate_registry(registry)
    names = [definition.name for definition in registry]
    unknown = set(selected) - set(names)
    if not selected or unknown:
        raise ValueError(f"Select known sources: {', '.join(names)}; unknown: {sorted(unknown)}")
    expanded = _expand_selection(set(selected), registry)
    # From here on only the selected definitions matter, still in registry order.
    definitions = [definition for definition in registry if definition.name in expanded]
    groups = _acceptance_groups(definitions)
    _check_producers_come_first(groups, definitions)
    return groups


def _expand_selection(selected: set[str], registry: Sequence[SourceDefinition]) -> set[str]:
    """Add the sources updated along with the selected ones, until none is missing."""
    while True:
        expanded = selected | {
            definition.name
            for definition in registry
            if selected.intersection(definition.update_with)
        }
        if any(definition.includes_all and definition.name in selected for definition in registry):
            expanded.update(definition.name for definition in registry)
        if expanded == selected:
            return selected
        selected = expanded


def _acceptance_groups(definitions: Sequence[SourceDefinition]) -> UpdatePlan:
    """Group the sources that are only accepted together, in registry order."""
    names = [definition.name for definition in definitions]
    if any(definition.includes_all for definition in definitions):
        return [names]
    groups = [[name] for name in names]
    for definition in definitions:
        for partner in definition.accept_with:
            if partner in names:
                groups = _join_groups(groups, {definition.name, partner}, names)
    return groups


def _join_groups(groups: UpdatePlan, members: set[str], names: Sequence[str]) -> UpdatePlan:
    """Merge the groups that hold any of the members, at the position of the first one."""
    touched = [group for group in groups if members.intersection(group)]
    joined = {name for group in touched for name in group}
    position = groups.index(touched[0])
    remaining = [group for group in groups if group not in touched]
    remaining.insert(position, [name for name in names if name in joined])
    return remaining


def _check_producers_come_first(
    groups: UpdatePlan, definitions: Sequence[SourceDefinition]
) -> None:
    """Reject a plan in which a source would run before one that produces its input."""
    position = {name: index for index, group in enumerate(groups) for name in group}
    for definition in definitions:
        for dependency in definition.inputs.values():
            if position.get(dependency.source, -1) > position[definition.name]:
                raise ValueError(
                    f"{definition.name}: joint acceptance conflicts with input producer order"
                )
