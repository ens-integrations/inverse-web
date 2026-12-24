import { Contract } from 'ethers';
import { Interface } from 'ethers/lib/utils';
import { dnsEncode, ensNormalize, namehash } from '@ethersproject/hash';
import type { Provider } from '@ethersproject/providers';

// ENS Universal Resolver, needed for ENSv2: ethers v5 reads the registry and the resolvers directly, which only works for ENSv1
// proxy owned by the ENS DAO, its address does not change: https://docs.ens.domains/resolvers/universal
const UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';
const UNIVERSAL_RESOLVER_ABI = [
  'function reverse(bytes lookupAddress, uint256 coinType) view returns (string primary, address resolver, address reverseResolver)',
  'function resolve(bytes name, bytes data) view returns (bytes result, address resolver)',
];
const ETH_COIN_TYPE = 60;
const TEXT_INTERFACE = new Interface(['function text(bytes32 node, string key) view returns (string)']);

// ccipReadEnabled: for names stored offchain or on an L2
const callUniversalResolver = async (provider: Provider, functionName: 'reverse' | 'resolve', args: any[]) => {
  try {
    return await new Contract(UNIVERSAL_RESOLVER, UNIVERSAL_RESOLVER_ABI, provider)[functionName](...args, { ccipReadEnabled: true });
  } catch (e: any) {
    // the contract reverts when there is no resolver, no record or when the primary name does not match the address
    if (e?.code === 'CALL_EXCEPTION') { return null }
    throw e;
  }
}

export const lookupEnsName = async (address: string, provider: Provider): Promise<string | null> => {
  const name = (await callUniversalResolver(provider, 'reverse', [address, ETH_COIN_TYPE]))?.primary;
  // a primary name which is not normalized is not valid
  return name && ensNormalize(name) === name ? name : null;
}

export const getEnsText = async (name: string, key: string, provider: Provider): Promise<string | null> => {
  const data = TEXT_INTERFACE.encodeFunctionData('text', [namehash(name), key]);
  const response = await callUniversalResolver(provider, 'resolve', [dnsEncode(name), data]);
  return response ? TEXT_INTERFACE.decodeFunctionResult('text', response.result)[0] : null;
}
