package attrappe

import (
	"maps"
	"slices"
)

func sortiert(m map[string]*team) []string      { return slices.Sorted(maps.Keys(m)) }
func sortiertZahl(m map[uint64][]byte) []uint64 { return slices.Sorted(maps.Keys(m)) }
