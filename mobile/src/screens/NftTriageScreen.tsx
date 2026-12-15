import React, { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Linking,
  StyleSheet,
  View,
} from "react-native";
import { Button, Card, Chip, Text } from "react-native-paper";

import {
  TriageTag,
  WalletNft,
  useAlchemist,
} from "../alchemist/alchemistApi";

export function NftTriageScreen() {
  const { data, triage, setTriageTag } = useAlchemist();
  const [hideSpam, setHideSpam] = useState(false);
  const [queueFilter, setQueueFilter] = useState<TriageTag | null>(null);

  const allItems = useMemo<WalletNft[]>(() => {
    const cols = data?.collections ?? [];
    return cols.flatMap((c) => c.items);
  }, [data]);

  const filtered = useMemo(() => {
    return allItems.filter((n) => {
      if (hideSpam && n.is_spam) return false;
      if (queueFilter && triage[n.mint] !== queueFilter) return false;
      return true;
    });
  }, [allItems, hideSpam, queueFilter, triage]);

  const burnCount = Object.values(triage).filter((v) => v === "BURN").length;
  const sellCount = Object.values(triage).filter((v) => v === "SELL").length;
  const keepCount = Object.values(triage).filter((v) => v === "KEEP").length;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Chip
          selected={hideSpam}
          onPress={() => setHideSpam((v) => !v)}
          compact
        >
          {hideSpam ? "Spam Hidden" : "Hide Spam"}
        </Chip>
        <Chip
          selected={queueFilter === "BURN"}
          onPress={() =>
            setQueueFilter((v) => (v === "BURN" ? null : "BURN"))
          }
          compact
        >
          Burn: {burnCount}
        </Chip>
        <Chip
          selected={queueFilter === "SELL"}
          onPress={() =>
            setQueueFilter((v) => (v === "SELL" ? null : "SELL"))
          }
          compact
        >
          Sell: {sellCount}
        </Chip>
        <Chip
          selected={queueFilter === "KEEP"}
          onPress={() =>
            setQueueFilter((v) => (v === "KEEP" ? null : "KEEP"))
          }
          compact
        >
          Keep: {keepCount}
        </Chip>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.mint}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {data
              ? "No NFTs match this filter."
              : "Scan a wallet on the Rent Alchemy tab first."}
          </Text>
        }
        renderItem={({ item }) => {
          const picked = triage[item.mint];
          return (
            <Card style={styles.card}>
              <Card.Content style={styles.cardRow}>
                {item.image ? (
                  <Image source={{ uri: item.image }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbFallback]}>
                    <Text style={styles.muted}>NFT</Text>
                  </View>
                )}
                <View style={styles.info}>
                  <Text numberOfLines={1} style={styles.name}>
                    {item.name}
                  </Text>
                  <Text style={styles.meta}>
                    Value: {item.value_label ?? "Tensor Market"}
                  </Text>
                  <Text style={styles.meta}>
                    Rarity (trait-derived): {item.rarity ?? "Edition"}
                  </Text>
                  <Text style={styles.meta}>
                    Utility: {item.utility ?? "Solana Art"}
                  </Text>
                  <View style={styles.btnRow}>
                    <Button
                      compact
                      mode={picked === "BURN" ? "contained" : "outlined"}
                      onPress={() => setTriageTag(item.mint, "BURN")}
                    >
                      Burn
                    </Button>
                    <Button
                      compact
                      mode={picked === "SELL" ? "contained" : "outlined"}
                      onPress={() => setTriageTag(item.mint, "SELL")}
                    >
                      Sell
                    </Button>
                    <Button
                      compact
                      mode={picked === "KEEP" ? "contained" : "outlined"}
                      onPress={() => setTriageTag(item.mint, "KEEP")}
                    >
                      Keep
                    </Button>
                  </View>
                  <View style={styles.linkRow}>
                    <Text
                      style={styles.link}
                      onPress={() =>
                        void Linking.openURL(
                          `https://www.tensor.trade/item/${item.mint}`
                        )
                      }
                    >
                      Tensor ↗
                    </Text>
                    <Text
                      style={styles.link}
                      onPress={() =>
                        void Linking.openURL(
                          `https://solscan.io/token/${item.mint}`
                        )
                      }
                    >
                      Solscan ↗
                    </Text>
                  </View>
                </View>
              </Card.Content>
            </Card>
          );
        }}
        ListFooterComponent={
          <Text style={styles.footer}>Data powered by CoinGecko API</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#060a14" },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(56,189,248,0.16)",
  },
  list: { padding: 12, gap: 10, paddingBottom: 32 },
  empty: { color: "#8ea3c4", textAlign: "center", marginTop: 40 },
  card: {
    backgroundColor: "#0c1324",
    borderColor: "rgba(56,189,248,0.2)",
    borderWidth: 1,
  },
  cardRow: { flexDirection: "row", gap: 12 },
  thumb: { width: 84, height: 84, borderRadius: 8, backgroundColor: "#111b33" },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  info: { flex: 1, gap: 4 },
  name: { color: "#e6eef8", fontWeight: "700", fontSize: 14 },
  meta: { color: "#94a3b8", fontSize: 11 },
  muted: { color: "#64748b", fontSize: 11 },
  btnRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  linkRow: { flexDirection: "row", gap: 16, marginTop: 4 },
  link: { color: "#22d3ee", fontSize: 11, textDecorationLine: "underline" },
  footer: {
    color: "#64748b",
    fontSize: 11,
    textAlign: "center",
    marginTop: 12,
  },
});
