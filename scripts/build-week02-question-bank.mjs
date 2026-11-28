import fs from 'node:fs/promises';
import path from 'node:path';

const week = 2;
const sets = [
  {
    topic: 'Introduction to Statistics', source: 'Introduction to Statistics.pdf',
    q: [
      ['What does the lecture call statistics?', 'The science of collecting, describing, analyzing, and drawing inferences from data', 'The process of storing files without examining them', 'A method limited to drawing charts', 'The study of writing software without using data', 'The lecture defines statistics through collecting, describing, analyzing, and inferring from data.', 5],
      ['What is a population in the lecture’s terminology?', 'The total group of elements or objects being studied', 'Only the observations selected for a sample', 'A numerical summary computed from a sample', 'A chart used to display categories', 'The slides define the population as the total elements or objects under study.', 7],
      ['What is a sample?', 'A subgroup studied to draw inferences about the population', 'The complete set of all objects of interest', 'A measure of variability', 'A type of categorical variable', 'A sample is the subgroup observed to make inferences about its larger population.', 7],
      ['A mean computed from sampled observations is called what?', 'A statistic', 'A population', 'A stratum', 'A class interval', 'The lecture says sample-computed mean, median, variance, and standard deviation are statistics.', 7],
      ['Which branch summarizes and organizes observed data?', 'Descriptive statistics', 'Inferential statistics', 'Hypothesis testing only', 'Sampling theory only', 'Descriptive statistics summarizes and organizes data.', 8],
      ['Which branch makes inferences about a population using a sample?', 'Inferential statistics', 'Descriptive statistics', 'Nominal classification', 'Frequency plotting', 'Inferential statistics makes population predictions or inferences from sample data.', 8],
      ['Which pair of measures is used to describe the center of data?', 'Mean and median', 'Range and variance', 'Frequency and class width', 'Population and sample', 'The lecture groups mean, median, and mode as measures of centrality.', 10],
      ['Which measures are listed as describing spread?', 'Range, variance, and standard deviation', 'Mean, median, and mode', 'Nominal, ordinal, and discrete', 'Population, sample, and statistic', 'The slides name range, variance, and standard deviation as measures of spread.', 10],
      ['Which data type has categories without a natural order?', 'Nominal qualitative data', 'Ordinal qualitative data', 'Continuous quantitative data', 'Discrete quantitative data', 'Nominal categories, such as colors, do not have a natural ordering.', 13],
      ['Which data type has categories with a natural ordering?', 'Ordinal qualitative data', 'Nominal qualitative data', 'Discrete quantitative data', 'Continuous quantitative data', 'The examples Poor, Good, Excellent show the natural order of ordinal data.', 13],
      ['Number of children in a class is classified as what?', 'Discrete quantitative data', 'Continuous quantitative data', 'Nominal qualitative data', 'Ordinal qualitative data', 'The slide lists number of kids in a class as discrete quantitative data.', 14],
      ['Body temperature is given as an example of which type?', 'Continuous quantitative data', 'Discrete quantitative data', 'Nominal qualitative data', 'Ordinal qualitative data', 'Body temperature appears in the continuous-data examples.', 14],
      ['For shirt colors, which summary does the lecture consider appropriate?', 'The frequency of each color', 'The average color', 'A regression coefficient for color labels', 'The variance of color names', 'The lecture rejects an average color and recommends counting category frequencies.', 15],
      ['Why does the lecture say regression is not valid for nominal shirt-color values?', 'The values are qualitative categories rather than quantitative measurements', 'The sample has too many rows', 'Regression requires a histogram first', 'Nominal categories always have equal distances', 'Nominal colors have no numeric scale suitable for the described regression analysis.', 15],
      ['A dataset records the number of students enrolled each year. Which analysis is suitable per the slides?', 'Mean, median, mode, variance, and regression can be considered for the quantitative values', 'Only a mode for nominal categories', 'Only a word-frequency plot', 'No numerical analysis can be used', 'The slide lists numerical summaries and regression for quantitative discrete data.', 16],
      ['What is the frequency of a categorical value?', 'The number of times that value appears', 'The average numerical magnitude of the value', 'The difference between the largest and smallest value', 'The number of categories multiplied by the sample size', 'Frequency counts how many times a value such as Red occurs.', 17],
      ['Which plot does the lecture recommend for frequencies in discrete data?', 'A histogram', 'A scatter plot restricted to categories', 'A box plot only', 'A regression line through category names', 'The slides say a histogram is useful for finding frequencies for discrete data.', 18],
      ['What can changing histogram bin or class size help reveal?', 'Different useful patterns in quantitative data', 'The population size without sampling', 'The null hypothesis automatically', 'The labels of nominal categories', 'The lecture says choosing an appropriate bin size can provide useful insights.', 18],
      ['Which plot is described as useful for comparing sets of data and similar to a histogram?', 'A frequency polygon', 'A stem label', 'A nominal scale', 'A population table', 'A frequency polygon is described as almost identical to a histogram and useful for comparison.', 19],
      ['When using two correlated features in the lecture’s ML example, what is suggested?', 'Use only one of the two features', 'Always duplicate both features', 'Convert both features to nominal labels', 'Remove the target variable', 'The slide says to feed only one of two correlated features and prefer uncorrelated features.', 26],
    ],
  },
  {
    topic: 'Descriptive Statistics', source: 'Descriptive Statistics.pdf',
    q: [
      ['What is the mean of a dataset?', 'Its average value', 'Its middle value after sorting', 'Its most frequent value', 'Its maximum minus minimum', 'The lecture defines the mean as the average.', 5],
      ['How is the median determined?', 'Find the middle value after sorting the data', 'Add the largest and smallest values', 'Choose the most frequent value', 'Divide the range by the sample size', 'The median is the middle value in an ordered list.', 5],
      ['How is the median found when the number of observations is even?', 'Average the two middle values', 'Choose the lower middle value only', 'Choose the larger middle value only', 'Average the minimum and maximum', 'For an even number of values the lecture averages the two middle values.', 5],
      ['What is the mode?', 'The most frequently occurring value', 'The average of all values', 'The midpoint of the range', 'The square root of variance', 'Mode is the value occurring most often; there may be multiple modes.', 5],
      ['What does the lecture call an outlier?', 'A value far from the other values in the data', 'The average value in a sample', 'The observation at the median position', 'Any value repeated more than once', 'An outlier is described as far off from the other values.', 7],
      ['Which centrality measure is sensitive to outliers?', 'Mean', 'Median', 'Mode', 'All three equally', 'The slides state the mean is sensitive to outliers while median and mode are not.', 7],
      ['Two samples have the same mean and median but different variability. What does this illustrate?', 'Centrality alone does not describe spread', 'The samples must contain identical values', 'The mean is not a numerical statistic', 'Spread can only be described by mode', 'The examples have equal mean and median but low versus high variability.', 8],
      ['How is range calculated?', 'Maximum minus minimum', 'Mean minus median', 'Sum divided by sample size', 'Third quartile minus first quartile', 'The lecture defines range as maximum value minus minimum value.', 9],
      ['For values from 23 to 36, what is the range?', '13', '59', '29', '36', 'The example computes 36 minus 23, which equals 13.', 9],
      ['Why is the range 77 for the sample 23, 24, 25, 27, 28, 30, 31, 32, 34, 100?', 'The maximum 100 minus the minimum 23 equals 77', 'The mean 29 is multiplied by the sample size', 'The median is subtracted from the mode', 'The two quartiles differ by 77', 'The slide explicitly calculates 100 − 23 = 77.', 10],
      ['What problem occurs if we simply sum deviations from the mean?', 'Positive and negative deviations cancel to zero', 'The sum always equals the range', 'The result is always the median', 'The sum cannot be calculated for samples', 'The lecture notes that the sum of deviations is zero and therefore does not describe spread.', 11],
      ['Which operation makes deviations useful for the variance calculation?', 'Square each deviation from the mean', 'Take only the smallest deviation', 'Replace deviations with category labels', 'Subtract the median from the range', 'The preferred solution shown squares each observation’s deviation from the mean.', 11],
      ['What denominator is used in the sample variance formula shown?', 'n − 1', 'n + 1', 'The maximum value', 'The number of categories', 'The lecture’s sample variance formula divides the squared-deviation sum by n − 1.', 12],
      ['For the sample 1, 2, 3, 4, 5, 6, what mean is used in the worked variance example?', '3.5', '3', '4', '21', 'The solution sums the six values and divides by six to get 3.5.', 14],
      ['What sample variance does the worked example for 1, 2, 3, 4, 5, 6 report?', '3.5', '1.87', '17.5', '6', 'The worked solution divides the squared deviations total 17.5 by five, giving 3.5.', 14],
      ['What standard deviation does the same worked example report, approximately?', '1.87', '3.5', '17.5', '0.35', 'The solution takes the square root of 3.5 and reports approximately 1.87.', 14],
      ['Which values make up the five-number summary?', 'Minimum, Q1, median, Q3, and maximum', 'Mean, mode, range, variance, and sample size', 'Minimum, mean, standard deviation, mode, and maximum', 'Q0, Q1, Q2, Q3, and variance', 'The slide lists minimum, first quartile, median, third quartile, and maximum.', 15],
      ['In a box plot, where is the box drawn?', 'From the first quartile to the third quartile', 'From the minimum to the maximum', 'From the mean to the mode', 'From zero to the median', 'The box spans Q1 through Q3.', 16],
      ['What does the line inside the box indicate?', 'The median', 'The mean', 'The range', 'The sample variance', 'A vertical line through the box marks the median.', 16],
      ['Using the stated rule, when is a value a high-side box-plot outlier?', 'When it is greater than Q3 + 1.5 × IQR', 'When it equals Q2', 'When it is less than Q1 + IQR', 'When it is within the box', 'The lecture gives the upper outlier condition as X > Q3 + 1.5 IQR.', 17],
    ],
  },
  {
    topic: 'Inferential Statistics', source: 'Inferential Statistics.pdf',
    q: [
      ['What is the main purpose of inferential statistics?', 'Use a sample to make predictions or inferences about a larger population', 'Describe only the values already observed without summarizing', 'Convert all qualitative values into continuous values', 'Choose a chart without considering data', 'The slides define inference as drawing conclusions about a population from sample data.', 5],
      ['Why might researchers sample professionals in a city instead of meeting every professional in India?', 'Studying every member of the population may be infeasible', 'A sample is always identical to the population', 'Sampling removes the need to analyze data', 'A city is necessarily the whole population', 'The lecture motivates inference by noting that contacting every professional is impractical.', 4],
      ['What is the population in an inferential study?', 'The whole group of interest', 'Only the participants selected for measurement', 'The statistic calculated from a sample', 'A set of model predictions', 'The population is the complete group the study aims to understand.', 8],
      ['What makes a sample useful for inference?', 'It should be representative of the population', 'It should contain only one natural cluster', 'It should exclude population segments', 'It should always be the largest possible dataset', 'The lecture says a sample/statistic is useful only if it represents the population.', 9],
      ['In simple random sampling, how is each individual selected?', 'Randomly, with the same chance at each stage', 'By selecting every member of a chosen stratum', 'By choosing a whole natural cluster', 'By selecting only subjects with the desired outcome', 'Simple random sampling gives each individual equal probability of selection at each stage.', 10],
      ['What is the defining first step of stratified sampling?', 'Divide the population into smaller groups called strata', 'Select a natural cluster and survey everyone in it', 'Sort outcomes by size and take the middle value', 'Assign every person to a different population', 'Stratified sampling partitions the population into strata before sampling from them.', 11],
      ['Why does stratified sampling take samples from each stratum?', 'To ensure each segment is represented in the sample', 'To ensure every selected unit belongs to one cluster', 'To make the sample equal to the full population', 'To avoid collecting any subgroup data', 'The slide says sampling each stratum ensures members from each segment are included.', 11],
      ['When is cluster sampling described as applicable?', 'When natural groupings are evident', 'When all variables are nominal', 'When the population has no groups', 'Only when each individual has an equal selection chance independently', 'The lecture introduces cluster sampling for evident natural groupings.', 12],
      ['In the cluster-sampling procedure shown, what happens after forming clusters?', 'Choose one or more clusters at random and sample everyone within them', 'Choose one individual from every possible population', 'Sort each cluster by its mean', 'Create strata and sample a fixed number from each', 'The described method randomly selects clusters and includes all members of the selected clusters.', 12],
      ['Villages or geographical areas are examples of what in cluster sampling?', 'Natural clusters', 'Statistics', 'Alternative hypotheses', 'Continuous variables', 'The lecture names villages and geographic areas as possible clusters.', 12],
      ['What does correlation measure?', 'The strength and direction of a relationship between two variables', 'The predicted value of one variable from another', 'The difference between two sample means', 'The count of values in a category', 'The slides distinguish correlation as measuring relationship strength and direction.', 14],
      ['What does regression allow an analyst to do?', 'Predict one variable based on another', 'Measure only the direction of a relationship', 'Select a random sample from a population', 'Determine whether categories are nominal', 'Regression is described as predicting one variable from another.', 14],
      ['Which method is used to test whether an inference is supported by evidence?', 'Hypothesis testing', 'Cluster sampling', 'A frequency polygon', 'A stem-and-leaf plot', 'Hypothesis testing is identified as a main tool for validating inferences.', 16],
      ['What does a null hypothesis represent in the lecture’s setup?', 'A baseline statement tested against an alternative hypothesis', 'The final conclusion before data collection', 'A sample that represents every population member', 'A cross-validation fold', 'The lecture says inference is tested by setting up H0 and H1.', 16],
      ['In k-fold cross-validation, into how many parts is the data partitioned?', 'k equally sized folds', 'One training set with no test set', 'Two permanently fixed equal halves only', 'One fold per feature', 'The procedure first partitions data into k equally sized folds.', 17],
      ['During one k-fold cross-validation round, which folds are used for training?', 'k − 1 folds', 'Only the held-out test fold', 'All folds including the test fold', 'No folds; the model is not trained', 'Each round trains on k−1 folds and tests on the remaining fold.', 17],
      ['What changes between rounds of k-fold cross-validation?', 'Which fold is held out for testing', 'The population being studied', 'The number k of folds', 'The definition of the target variable', 'The procedure rotates the test fold so each segment is held out in turn.', 17],
      ['How does the lecture combine the results from the cross-validation rounds?', 'Average the results to obtain an overall performance metric', 'Keep only the first fold’s result', 'Sum the training sample sizes', 'Choose the lowest training accuracy without testing', 'The final step aggregates results by averaging across test folds.', 17],
      ['A medical researcher wants to infer whether a new drug is effective. Which broad method area does the lecture say helps?', 'Inferential statistics', 'Descriptive statistics only', 'Nominal coding', 'Box plotting only', 'Medical researchers are given as an example of using inference to assess drug effectiveness.', 13],
      ['A team compares two models and selects useful predictors. Which uses are named for inferential statistics?', 'Model comparison and feature selection', 'File compression and code formatting', 'Only plotting categorical frequencies', 'Only calculating a sample maximum', 'The importance slide explicitly lists comparing models and feature selection.', 6],
    ],
  },
  {
    topic: 'Hypothesis Testing', source: 'Introduction to Hypothesis.pdf',
    q: [
      ['What is a statistical hypothesis?', 'A statement about a population parameter examined using sample data', 'A complete listing of every value in a population', 'A chart used to display sample frequencies', 'A rule for choosing a histogram bin', 'The lecture defines a hypothesis as a population-parameter statement to analyze with sample data.', 4],
      ['What does the null hypothesis H0 generally state?', 'There is no effect, difference, or change', 'A desired effect has already been proved', 'The sample equals the population', 'The alternative must be directional', 'H0 is described as a statement of no effect or no difference.', 6],
      ['What does the alternative hypothesis H1 or Ha indicate?', 'The presence of an effect or difference being investigated', 'That no effect is present', 'That the sample was selected randomly', 'That the test has no significance level', 'The alternative hypothesis indicates an effect or difference the researcher wants evidence for.', 6],
      ['A company claims a new cholesterol drug is more effective. What is the null in the lecture example?', 'The new drug is no more effective than the current market leader', 'The new drug is more effective than the current market leader', 'The sample has no cholesterol measurements', 'The two treatments have identical sample sizes', 'The example states H0 as no greater effectiveness than the current leader.', 8],
      ['Which test is listed among commonly used hypothesis tests?', 'ANOVA', 'K-fold sampling', 'A box plot', 'A frequency polygon', 'The common test list includes t-test, z-test, ANOVA, and chi-square.', 9],
      ['What is a t-test used to compare in the lecture?', 'Means of two groups', 'Frequencies of nominal categories only', 'Ranges of three or more populations', 'The number of cross-validation folds', 'The slides describe a t-test as comparing group means for a statistically meaningful difference.', 10],
      ['What does a p-value help determine?', 'Statistical significance in a test', 'The number of strata in a population', 'The median of two samples', 'The size of the population', 'The lecture introduces the p-value as a measure used to determine statistical significance.', 11],
      ['For p-value > 0.05, what decision rule is shown?', 'Do not reject the null hypothesis', 'Reject the null as highly significant', 'Accept the alternative as proven', 'Change to a two-sample test automatically', 'The slide says p > 0.05 is not statistically significant, so do not reject H0.', 12],
      ['For p-value < 0.05, what decision does the slide give?', 'Reject H0 in favor of H1', 'Do not reject H0', 'Increase the sample mean', 'Change the significance level after seeing results', 'The p < 0.05 rule on the slide rejects the null in favor of the alternative.', 12],
      ['What interpretation is attached to p-value < 0.01 in the lecture?', 'Highly statistically significant evidence; reject H0', 'No statistical significance; keep H0', 'A two-tailed test is required', 'The test has zero degrees of freedom', 'The slide labels p < 0.01 as highly significant and rejects H0.', 12],
      ['Which t-test compares one group mean with a set or population mean?', 'One-sample t-test', 'Independent two-sample t-test', 'Paired-sample t-test', 'Chi-square test', 'The one-sample test compares one group’s average with a given mean.', 14],
      ['Which t-test compares means from two different samples?', 'Two-sample t-test', 'One-sample t-test', 'Paired-sample t-test', 'ANOVA', 'The slides say the two-sample t-test compares means of two different samples.', 15],
      ['When is a paired-sample t-test appropriate in the lecture?', 'Comparing a group at two times or under two conditions', 'Comparing three or more unrelated groups', 'Testing only categorical distributions', 'Comparing a sample mean to a fixed population parameter', 'The paired test is described for the same group observed under two conditions or at two times.', 16],
      ['What is the first calculation in the paired-test procedure shown?', 'Compute the difference for each pair of observations', 'Compute the maximum of all observations', 'Partition the data into k folds', 'Replace all differences by their absolute ranks', 'The slide begins by calculating each paired difference dᵢ = yᵢ − xᵢ.', 17],
      ['When does the lecture say to use ANOVA?', 'When comparing means of three or more groups', 'When comparing a single mean to a specified value', 'Only for two paired measurements', 'Only to test one categorical variable against chance', 'ANOVA is listed for comparing means across three or more groups.', 18],
      ['What kind of data is the chi-square test used for in the lecture?', 'Categorical data', 'Only continuous measurements', 'Paired numerical differences only', 'Only model residuals', 'The slides say chi-square assesses an observed distribution for categorical data.', 19],
      ['Which sequence matches the general hypothesis-test process?', 'State hypotheses, choose α, select/calculate a test, decide, interpret', 'Choose a conclusion, collect data, then invent hypotheses', 'Plot a histogram, calculate a median, stop', 'Select α after interpreting the result, then choose data', 'The five steps are stated in that order on the process slide.', 20],
      ['How does the lecture define degrees of freedom?', 'The number of independent values that can vary in an analysis', 'The number of hypotheses tested', 'The total number of population members', 'The chance that a null hypothesis is true', 'The slide describes degrees of freedom as independent values free to vary.', 21],
      ['Using the formula DF = N − P, what do N and P represent?', 'N is sample size; P is the number of estimated parameters or relationships', 'N is number of predictors; P is the p-value', 'N is population size; P is the number of samples', 'N is the null hypothesis; P is the alternative', 'The formula slide defines N as sample size and P as parameters/relationships estimated.', 22],
      ['What distinguishes a one-tailed test from a two-tailed test?', 'A one-tailed alternative specifies a direction; a two-tailed alternative does not', 'A one-tailed test compares two samples; a two-tailed test compares one', 'A one-tailed test uses categories; a two-tailed uses numbers', 'A one-tailed test has no null hypothesis', 'The slides define one-tailed alternatives as directional and two-tailed as non-directional.', 23],
    ],
  },
  {
    topic: 'Probability', source: 'Introduction to Probability.pdf',
    q: [
      ['Why is probability useful in machine learning according to the lecture?', 'It helps manage uncertainty and make decisions with incomplete information', 'It eliminates noisy data automatically', 'It guarantees every model is perfect', 'It replaces the need to collect data', 'The slides connect probability to uncertainty and real-world decisions with incomplete information.', 4],
      ['Which is listed as a source of uncertainty in machine learning?', 'Noisy data', 'A certain event', 'A sorted sample', 'A complete population census', 'Noisy data is one of the three uncertainty sources on the slide.', 4],
      ['Which additional uncertainty source is listed?', 'Incomplete coverage of the problem domain', 'A probability equal to one', 'The use of a frequency plot', 'An event with no outcomes', 'Incomplete domain coverage is explicitly listed as a source of uncertainty.', 4],
      ['How does the lecture define probability?', 'A way to quantify uncertainty about events in a universe of outcomes', 'A count of all population members', 'A measure of centrality', 'A method for organizing Python modules', 'The slide describes probability as quantifying uncertainty associated with events.', 5],
      ['In a die example, what is an event?', 'A subset of possible outcomes in the universe', 'The complete set of all possible outcomes only', 'The average of the outcomes', 'A sample statistic', 'The lecture distinguishes the outcome universe from any subset called an event.', 5],
      ['What is the basic probability formula shown?', 'Favorable outcomes divided by total outcomes in the sample space', 'Total outcomes divided by favorable outcomes', 'Mean divided by variance', 'Observed count multiplied by sample size', 'The slide gives P(E) as favorable outcomes over total sample-space outcomes.', 8],
      ['For a fair six-sided die, what is the probability of an odd result?', '1/2', '1/6', '2/3', '1', 'Three of six outcomes are odd, so the favorable-to-total ratio is 3/6 = 1/2.', 8],
      ['What probability is assigned to an impossible event?', '0', '1', '1/2', 'It cannot be represented', 'The foundational rules slide assigns probability 0 to an impossible event.', 9],
      ['What probability is assigned to a certain event?', '1', '0', '1/6', 'It depends on the sample mean', 'The slide states that a certain event has probability 1.', 9],
      ['When does the lecture’s addition rule P(A or B) = P(A) + P(B) apply?', 'For mutually exclusive events', 'For any dependent events', 'Only when events happen together', 'Only for a continuous variable', 'The slide explicitly describes the addition rule for mutually exclusive events.', 9],
      ['When does the shown multiplication rule P(A and B) = P(A)P(B) apply?', 'When the two events are independent', 'When the events are mutually exclusive', 'Only when one event causes the other', 'For all pairs of events regardless of dependence', 'The lecture presents this multiplication rule for independent events.', 9],
      ['What does independence mean in the equation shown?', 'The joint probability equals the product of the two event probabilities', 'The events cannot both occur', 'One event always determines the other', 'Both events must have probability zero', 'The slide defines independence with P(E and F) = P(E)P(F).', 10],
      ['What is conditional probability?', 'The probability of an event given that another event has occurred', 'The probability of two impossible events', 'The average probability across all samples', 'The probability that a sample is a population', 'The lecture describes conditional probability as updating a probability with known information.', 11],
      ['How is conditional probability written in the slides?', 'P(A|B)', 'P(B|A)', 'P(A and B)', 'P(A)+P(B)', 'The notation shown for A given B is P(A|B).', 11],
      ['In the conditional-probability formula, what does P(A ∩ B) represent?', 'The joint probability that both A and B occur', 'The probability that neither event occurs', 'The conditional probability of B alone', 'The probability of A divided by the sample size', 'The slide defines the intersection term as the probability both events occur.', 11],
      ['Bayes’ theorem is described as an extension of what?', 'Conditional probability', 'The range formula', 'The sample-variance formula', 'Simple random sampling', 'The lecture explicitly calls Bayes’ theorem an extension of conditional probability.', 13],
      ['What does Bayes’ theorem help do when new information arrives?', 'Update probability estimates', 'Remove the need for a sample space', 'Guarantee a null hypothesis is false', 'Calculate the median of a dataset', 'The slide says Bayes’ theorem updates estimates as new evidence becomes available.', 13],
      ['Which data-science application of Bayes’ theorem is mentioned?', 'Spam filtering', 'Sorting a Python list', 'Drawing a box plot', 'Calculating a sample range', 'Spam filtering and diagnostic tests are given as applications.', 13],
      ['In the email example, what is P(Spam) before considering the word “free”?', '0.02', '0.05', '0.8', '0.2', 'The example states that 2% of all emails are spam, or 0.02.', 14],
      ['In the email example, what is P(Free|Spam)?', '0.8', '0.05', '0.02', '0.5', 'The example gives 0.8 as the chance that “free” appears in a spam email.', 15],
    ],
  },
];

const materialDirectory = path.join(process.cwd(), 'data', 'study-materials', 'week-02');
const source = JSON.parse(await fs.readFile(path.join(materialDirectory, 'week-02-source.json'), 'utf8'));
const sourceNames = new Set(source.sources.map((item) => item.source));
const questions = [];
for (const group of sets) {
  if (!sourceNames.has(group.source) || group.q.length !== 20) throw new Error(`Invalid source/question set for ${group.topic}`);
  for (const [index, row] of group.q.entries()) {
    const [question_text, correct, option_a, option_b, option_c, explanation, source_page] = row;
    const options = [correct, option_a, option_b, option_c];
    const correctIndex = (index * 7 + group.q.length) % 4;
    const rotated = [...options.slice(correctIndex), ...options.slice(0, correctIndex)];
    const difficulty = index < 6 ? 'easy' : index < 14 ? 'medium' : 'hard';
    questions.push({
      question_id: `DP-W02-${String(questions.length + 1).padStart(3, '0')}`,
      week_number: week,
      topic_name: group.topic,
      question_text,
      option_a: rotated[0], option_b: rotated[1], option_c: rotated[2], option_d: rotated[3],
      correct_option: String.fromCharCode(65 + rotated.indexOf(correct)),
      explanation,
      difficulty,
      source_material_name: group.source,
      source_page,
      is_published: false,
      review_status: 'draft',
    });
  }
}
const out = path.join(process.cwd(), 'data', 'question-bank', 'week-02.json');
await fs.writeFile(out, JSON.stringify(questions, null, 2) + '\n');
console.log(`Wrote ${questions.length} Week 2 questions to ${out}`);
