// src/pages/LiveWorkoutSessionPage.js - VERSÃO CORRIGIDA E SIMPLIFICADA
import React, { useState, useEffect, useMemo } from 'react';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { useWorkout } from '../context/WorkoutContext';
import { logger } from '../utils/logger';
import useWakeLock from '../hooks/useWakeLock';
import { sortPlanExercises } from '../utils/exerciseOrderUtils';
import { FaChevronDown, FaStopwatch, FaTimes, FaHistory, FaCloud, FaCloudUploadAlt, FaExclamationTriangle } from 'react-icons/fa';
import ExerciseLiveCard from '../components/Workout/ExerciseLiveCard'; 
import SupersetCard from '../components/Workout/SupersetCard';
import RestTimer from '../components/Workout/RestTimer'; 
import { getExerciseHistoryService } from '../services/progressService'; 
import ExerciseHistoryModal from '../components/Workout/ExerciseHistoryModal';
import ConfirmationModal from '../components/Common/ConfirmationModal'; 

// --- Styled Components (Definições movidas para o topo) ---
const PageContainer = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: ${({ theme }) => theme.colors.background};
  z-index: 1100;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  /* Header (~56px) + notch/Dynamic Island; footer + home indicator */
  padding:
    calc(56px + env(safe-area-inset-top, 0px) + 12px)
    clamp(15px, 4vw, 40px)
    calc(88px + env(safe-area-inset-bottom, 0px) + 24px);
`;

const SessionHeader = styled.header`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  /* Empurra conteúdo abaixo do notch / Dynamic Island / status bar */
  padding:
    calc(8px + env(safe-area-inset-top, 0px))
    clamp(12px, 4vw, 40px)
    10px;
  background-color: ${({ theme }) => theme.colors.background};
  z-index: 1200;
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardBorder};
`;

const MinimizeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  /* Área de toque ≥ 44px (HIG), visual = só a seta */
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  margin: 0;
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textMain};
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;

  &:active {
    opacity: 0.65;
  }
`;

const SessionTitle = styled.h1`
  font-size: 1.5rem;
  color: ${({ theme }) => theme.colors.textMain};
  margin: 12px 0 20px;
  text-align: center;
  font-weight: 600;
`;

const SessionTimer = styled.div`
  font-size: 1.05rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textMuted};
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
`;

const SyncIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  color: ${({ theme, synced, error }) => 
    error ? theme.colors.error : 
    synced ? theme.colors.success : 
    theme.colors.warning || theme.colors.primary};
  padding: 4px 8px;
  border-radius: 12px;
  background-color: ${({ theme, synced, error }) => 
    error ? `${theme.colors.error}20` : 
    synced ? `${theme.colors.success}20` : 
    `${theme.colors.warning || theme.colors.primary}20`};
`;

const Footer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 12px 15px calc(12px + env(safe-area-inset-bottom, 0px));
  background-color: ${({ theme }) => theme.colors.background};
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.3);
  z-index: 1200;
  display: flex;
  gap: 10px;
  justify-content: center;
`;

const FooterButton = styled.button`
  flex: 1;
  padding: 14px 12px;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius};
  font-size: 1.05rem;
  font-weight: bold;
  cursor: pointer;
  transition: filter 0.2s;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  &:hover { filter: brightness(1.1); }
  &:disabled { opacity: 0.6; cursor: not-allowed; }
`;

const FinishButton = styled(FooterButton)`
  background-color: ${({ theme }) => theme.colors.success};
  color: white;
`;

const CancelButton = styled(FooterButton)`
  background-color: ${({ theme }) => theme.colors.error};
  color: white;
`;

const BlockContainer = styled.div`
  background-color: ${({ theme, isSuperset }) => isSuperset ? theme.colors.cardBackground : 'transparent'};
  border-left: ${({ theme, isSuperset }) => isSuperset ? `4px solid ${theme.colors.primary}` : 'none'};
  border-radius: ${({ theme }) => theme.borderRadius};
  padding: ${({ isSuperset }) => isSuperset ? '20px' : '0'};
  margin-bottom: 20px;
  box-shadow: ${({ isSuperset }) => isSuperset ? '0 4px 15px rgba(0,0,0,0.1)' : 'none'};
`;

const ExerciseHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
`;

const ExerciseTitle = styled.h2`
  color: ${({ theme }) => theme.colors.textMain};
  font-size: 1.3rem;
  margin: 0;
`;

const ExerciseActions = styled.div`
  display: flex;
  gap: 15px;
  align-items: center;
`;

const ActionButton = styled.button`
  background: transparent;
  border: none;
  color: grey;
  cursor: pointer;
  font-size: 1.2rem;
  padding: 5px;
  &:hover { color: ${({ theme }) => theme.colors.primary}; }
`;

const LiveWorkoutSessionPage = () => {
  const { authState } = useAuth();
  const { activeWorkout, finishWorkout, cancelWorkout, persistCompletedSet, setIsMinimized, lastPerformances, syncStatus, syncWithBackend} = useWorkout();
  
  const [elapsedTime, setElapsedTime] = useState(0);
  const [activeRestTimer, setActiveRestTimer] = useState({ active: false, duration: 90, key: 0 });
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedExerciseName, setSelectedExerciseName] = useState('');
  const [lastCompletedSet, setLastCompletedSet] = useState(null);
  const [showCancelWorkoutModal, setShowCancelWorkoutModal] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  // Manter o ecrã ligado durante o treino
  useWakeLock(!!activeWorkout);

  // Lógica do cronómetro que depende do 'activeWorkout' do contexto
  useEffect(() => {
    if (!activeWorkout) return;
    setElapsedTime(Math.floor((Date.now() - activeWorkout.startTime) / 1000)); // Valor inicial
    const timerInterval = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - activeWorkout.startTime) / 1000));
    }, 1000);
    return () => clearInterval(timerInterval);
  }, [activeWorkout]);

  const exerciseBlocks = useMemo(() => {
    if (!activeWorkout || !activeWorkout.planExercises || activeWorkout.planExercises.length === 0) {
      return [];
    }

    // GARANTIR ordenação usando função utilitária
    const exercisesInOrder = sortPlanExercises(activeWorkout.planExercises);
    
    // Usamos 'reduce' para agrupar por 'order', que representa a ordem dos blocos.
    const blocksByOrder = exercisesInOrder.reduce((acc, exercise) => {
      const blockOrder = exercise.order !== null && exercise.order !== undefined ? exercise.order : 0;
      
      // Se ainda não vimos este bloco, criamos uma nova lista para ele.
      if (!acc[blockOrder]) {
        acc[blockOrder] = [];
      }
      
      // Adicionamos o exercício ao seu respetivo bloco.
      acc[blockOrder].push(exercise);
      
      return acc;
    }, {});

    // O resultado de 'reduce' é um objeto. Convertemos para uma lista de blocos.
    // Ordenar as chaves do objeto para garantir ordem correta dos blocos
    const sortedBlockOrders = Object.keys(blocksByOrder).map(Number).sort((a, b) => a - b);
    // Ordenar os exercícios dentro de cada bloco por internalOrder
    return sortedBlockOrders.map(order => {
      const block = blocksByOrder[order];
      return block.sort((a, b) => {
        const internalOrderA = a.internalOrder !== null && a.internalOrder !== undefined ? a.internalOrder : 0;
        const internalOrderB = b.internalOrder !== null && b.internalOrder !== undefined ? b.internalOrder : 0;
        return internalOrderA - internalOrderB;
      });
    });

  }, [activeWorkout]);

  const planToExerciseId = useMemo(() => {
    const map = {};
    (activeWorkout?.planExercises || []).forEach(pe => {
      const planId = pe.id ?? pe.planExerciseId;
      const exId = pe.exerciseDetails?.id;
      if (planId && exId) map[planId] = exId;
    });
    return map;
  }, [activeWorkout]);
  

  const handleSetComplete = async (performanceData) => {
    const { planExerciseId, setNumber, performedWeight, performedReps, restSeconds } = performanceData;
    const exerciseId = planToExerciseId[planExerciseId];
    if (!exerciseId) {
      logger.error('Sem exerciseId para planExerciseId', planExerciseId);
      alert('Não foi possível identificar o exercício. Reinicie o treino ou contacte o suporte.');
      throw new Error('exerciseId em falta');
    }
    const firstSetKey = `${planExerciseId}-1`;
    const materialUsed = activeWorkout?.setsData?.[firstSetKey]?.materialUsed ?? null;
    await persistCompletedSet({
      trainingId: activeWorkout.trainingId || null,
      workoutPlanId: activeWorkout.id,
      planExerciseId,
      exerciseId,
      setNumber,
      performedWeight,
      performedReps,
      performedAt: new Date().toISOString(),
      materialUsed: materialUsed && String(materialUsed).trim() ? String(materialUsed).trim() : undefined,
      existingPerformanceId: performanceData.existingPerformanceId,
    });
    setLastCompletedSet({ planExerciseId, setNumber, restSeconds });
  };
  
  // useEffect para processar o tempo de descanso após o setsData ser atualizado
  useEffect(() => {
    if (!lastCompletedSet || !activeWorkout) return;
    
    const { planExerciseId, setNumber, restSeconds } = lastCompletedSet;
    
    // Encontrar o bloco ao qual este exercício pertence
    const currentBlock = exerciseBlocks.find(block => 
      block.some(ex => {
        const exId = ex.id || ex.planExerciseId;
        return exId === planExerciseId;
      })
    );
    
    if (!currentBlock) {
      setLastCompletedSet(null);
      return;
    }
    
    const isSuperset = currentBlock.length > 1;
    
    let shouldShowRestTimer = false;
    
    if (!isSuperset) {
      // Se não for supersérie, mostrar sempre após cada série
      shouldShowRestTimer = true;
    } else {
      // Se for supersérie, só mostrar timer quando completar série do ÚLTIMO exercício do bloco
      // Ordenar o bloco para garantir ordem correta
      const sortedBlock = [...currentBlock].sort((a, b) => {
        // Usar internalOrder se disponível, senão usar a ordem no array
        const orderA = a.internalOrder !== undefined ? a.internalOrder : currentBlock.indexOf(a);
        const orderB = b.internalOrder !== undefined ? b.internalOrder : currentBlock.indexOf(b);
        return orderA - orderB;
      });
      
      const lastExerciseInBlock = sortedBlock[sortedBlock.length - 1];
      const lastExerciseId = lastExerciseInBlock.id || lastExerciseInBlock.planExerciseId;
      
      // Só mostrar timer se a série completada foi do último exercício do bloco
      if (lastExerciseId === planExerciseId) {
        shouldShowRestTimer = true;
      }
    }

    if (shouldShowRestTimer) {
      const restDuration = restSeconds ?? 90;
      setActiveRestTimer({ active: true, duration: restDuration, key: Date.now() });
    }
    
    // Reset
    setLastCompletedSet(null);
  }, [activeWorkout?.setsData, lastCompletedSet, exerciseBlocks]);
  
  const handleShowHistory = async (exercise) => {
    setLoadingHistory(true);
    setSelectedExerciseName(exercise.name);
    setIsHistoryModalOpen(true);
    try {
      // Passa o trainingId atual para excluir registos do treino em andamento
      const excludeTrainingId = activeWorkout?.trainingId || null;
      const data = await getExerciseHistoryService(exercise.id, authState.token, excludeTrainingId);
      // mantém só as 3 mais recentes (assumindo que já vem ordenado desc; se não, ordena por createdAt desc antes)
      setHistoryData((data || []).slice(0, 3));
    } catch (error) {
      console.error("Erro ao buscar histórico:", error);
      setHistoryData([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const formatTime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours > 0 ? String(hours).padStart(2, '0') + ':' : ''}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };
  
  // Se não houver treino ativo, o componente não renderiza nada (controlado pelo App.js)
  if (!activeWorkout) return null;

  return (
    <>
      <PageContainer>
        <SessionHeader>
          <MinimizeButton
            type="button"
            onClick={() => setIsMinimized(true)}
            aria-label="Minimizar treino"
            title="Minimizar treino"
          >
            <FaChevronDown aria-hidden />
          </MinimizeButton>
          <SessionTimer>
            <FaStopwatch /> {formatTime(elapsedTime)}
            {syncStatus && (
              <SyncIndicator 
                synced={syncStatus.synced} 
                error={syncStatus.error}
                onClick={!syncStatus.synced && syncWithBackend ? () => syncWithBackend(activeWorkout) : undefined}
                style={{ cursor: !syncStatus.synced && syncWithBackend ? 'pointer' : 'default' }}
                title={syncStatus.error || (syncStatus.synced ? 'Sincronizado' : 'A sincronizar...')}
              >
                {syncStatus.error ? (
                  <>
                    <FaExclamationTriangle /> {syncStatus.error}
                  </>
                ) : syncStatus.synced ? (
                  <>
                    <FaCloud /> Sincronizado
                  </>
                ) : (
                  <>
                    <FaCloudUploadAlt /> A sincronizar...
                  </>
                )}
              </SyncIndicator>
            )}
          </SessionTimer>
        </SessionHeader>

        <SessionTitle>{activeWorkout.name}</SessionTitle>

          {exerciseBlocks.map((block, index) => {
                    const isSuperset = block.length > 1;

                    if (isSuperset) {
                        return (
                            <SupersetCard
                                key={`superset-${block[0].supersetGroup || index}`}
                                exercises={block}
                                onSetComplete={handleSetComplete}
                                onShowHistory={handleShowHistory}
                                trainingId={activeWorkout.trainingId || null}
                                workoutPlanId={activeWorkout.id}
                                lastPerformances={lastPerformances}
                            />
                        );
                    } else {
                        const planExercise = block[0];
                        return (
                            <div key={planExercise.id} style={{ marginBottom: '40px' }}>
                                <ExerciseHeader>
                                    <ExerciseTitle>{planExercise.exerciseDetails.name}</ExerciseTitle>
                                    <ExerciseActions>
                                        <ActionButton onClick={() => handleShowHistory(planExercise.exerciseDetails)} title="Ver Histórico"><FaHistory /></ActionButton>
                                    </ExerciseActions>
                                </ExerciseHeader>
                                <ExerciseLiveCard
                                    planExercise={planExercise}
                                    exerciseName={null}
                                    onSetComplete={handleSetComplete}
                                    trainingId={activeWorkout.trainingId || null}
                                    workoutPlanId={activeWorkout.id}
                                    lastPerformance={lastPerformances[planExercise.exerciseDetails.id]}
                                />
                            </div>
                );
              }
            })}
            
            <div style={{ height: '80px' }} /> 

            <Footer>
              <CancelButton onClick={() => setShowCancelWorkoutModal(true)} disabled={isFinishing}><FaTimes /> Cancelar</CancelButton>
              <FinishButton onClick={async () => {
                if (isFinishing) return;
                setIsFinishing(true);
                try {
                  await finishWorkout();
                } catch (err) {
                  logger.error('Erro ao concluir treino:', err);
                } finally {
                  setIsFinishing(false);
                }
              }} disabled={isFinishing}>
                {isFinishing ? 'A concluir...' : 'Concluir Treino'}
              </FinishButton>
            </Footer>
      </PageContainer>
            
            {isHistoryModalOpen && (
              <ExerciseHistoryModal 
                isOpen={isHistoryModalOpen}
                onClose={() => setIsHistoryModalOpen(false)}
                data={historyData}
                isLoading={loadingHistory}
                exerciseName={selectedExerciseName}
              />
            )}

            {activeRestTimer.active && ( <RestTimer key={activeRestTimer.key} duration={activeRestTimer.duration} onFinish={() => setActiveRestTimer({ ...activeRestTimer, active: false })} /> )}

            <ConfirmationModal
                isOpen={showCancelWorkoutModal}
                onClose={() => setShowCancelWorkoutModal(false)}
                onConfirm={() => {
                    setShowCancelWorkoutModal(false);
                    cancelWorkout();
                }}
                title="Cancelar Treino"
                message="Tem a certeza? Todos os dados registados serão perdidos."
                confirmText="Cancelar Treino"
                cancelText="Continuar"
                danger={true}
                loading={false}
            />
          </>
        );
      };

export default LiveWorkoutSessionPage;